<?php

namespace App\Services\Payments;

use Illuminate\Support\Str;
use InvalidArgumentException;

class QrisService
{
    public function generateDynamicQris(float|string $amount, ?string $reference = null): array
    {
        $numericAmount = round((float) $amount, 2);
        if ($numericAmount <= 0) {
            throw new InvalidArgumentException('QRIS amount must be greater than zero.');
        }

        $formattedAmount = $this->formatTag54Amount($numericAmount);
        $reference = $reference !== null && trim($reference) !== ''
            ? trim($reference)
            : 'QRIS-'.now()->format('YmdHis').'-'.strtoupper(Str::random(4));

        $billReference = $this->sanitizeAscii($reference, 25, 'MOKAPRO');
        $merchantName = $this->sanitizeAscii((string) config('mokapro.qris.merchant_name', 'MokaPro Coffee'), 25, 'MokaPro Coffee');
        $merchantCity = $this->sanitizeAscii((string) config('mokapro.qris.merchant_city', 'Jakarta'), 15, 'Jakarta');
        $nmid = $this->sanitizeAscii((string) config('mokapro.qris.nmid', 'ID1020000000001'), 15, 'ID1020000000001');
        $staticPayload = trim((string) config('mokapro.qris.static_payload', ''));
        $expirySeconds = max(60, min(1800, (int) config('mokapro.qris.expiry_seconds', 300)));

        $mode = 'sandbox';
        if ($staticPayload !== '') {
            $parsed = $this->parseStaticPayload($staticPayload);
            if ($parsed !== null) {
                $mode = 'merchant';
                $merchantName = $this->sanitizeAscii($parsed['tags']['59'] ?? $merchantName, 25, $merchantName);
                $merchantCity = $this->sanitizeAscii($parsed['tags']['60'] ?? $merchantCity, 15, $merchantCity);
                $payload = $this->buildDynamicFromStaticTags($parsed['tags'], $formattedAmount, $billReference);
            } else {
                $payload = $this->buildSandboxDynamicPayload($formattedAmount, $billReference, $merchantName, $merchantCity, $nmid);
            }
        } else {
            $payload = $this->buildSandboxDynamicPayload($formattedAmount, $billReference, $merchantName, $merchantCity, $nmid);
        }

        return [
            'reference' => $reference,
            'payload' => $payload,
            'amount' => number_format($numericAmount, 2, '.', ''),
            'merchant_name' => $merchantName,
            'merchant_city' => $merchantCity,
            'mode' => $mode,
            'expires_at' => now()->addSeconds($expirySeconds)->toIso8601String(),
            'expires_in_seconds' => $expirySeconds,
        ];
    }

    public function calculateCrc16(string $data): string
    {
        $crc = 0xFFFF;
        $length = strlen($data);

        for ($i = 0; $i < $length; $i++) {
            $crc ^= ord($data[$i]) << 8;
            for ($bit = 0; $bit < 8; $bit++) {
                if (($crc & 0x8000) !== 0) {
                    $crc = (($crc << 1) ^ 0x1021) & 0xFFFF;
                } else {
                    $crc = ($crc << 1) & 0xFFFF;
                }
            }
        }

        return strtoupper(str_pad(dechex($crc), 4, '0', STR_PAD_LEFT));
    }

    public function verifyCrc16(string $payload): bool
    {
        if (strlen($payload) < 8) {
            return false;
        }

        $tagAndLength = substr($payload, -8, 4);
        $givenCrc = substr($payload, -4);
        if ($tagAndLength !== '6304' || ! preg_match('/\A[0-9A-F]{4}\z/', $givenCrc)) {
            return false;
        }

        $bodyWithCrcPrefix = substr($payload, 0, -4);

        return hash_equals($this->calculateCrc16($bodyWithCrcPrefix), $givenCrc);
    }

    private function buildDynamicFromStaticTags(array $tags, string $formattedAmount, string $billReference): string
    {
        unset($tags['63']);
        $tags['00'] = $tags['00'] ?? '01';
        $tags['01'] = '12';
        $tags['53'] = $tags['53'] ?? '360';
        $tags['54'] = $formattedAmount;

        $existing62 = isset($tags['62']) ? $this->parseTlv($tags['62']) : null;
        $subTags62 = is_array($existing62) ? $existing62 : [];
        $subTags62['01'] = $billReference;
        ksort($subTags62, SORT_STRING);
        $tags['62'] = $this->serializeTlv($subTags62);

        ksort($tags, SORT_STRING);
        $body = $this->serializeTlv($tags).'6304';

        return $body.$this->calculateCrc16($body);
    }

    private function buildSandboxDynamicPayload(
        string $formattedAmount,
        string $billReference,
        string $merchantName,
        string $merchantCity,
        string $nmid,
    ): string {
        $merchantAccount = $this->serializeTlv([
            '00' => 'ID.CO.QRIS.WWW',
            '01' => '9360091430000000001',
            '02' => $nmid,
            '03' => 'UMI',
        ]);

        $additionalData = $this->serializeTlv([
            '01' => $billReference,
        ]);

        $body = $this->serializeTlv([
            '00' => '01',
            '01' => '12',
            '26' => $merchantAccount,
            '52' => '5814',
            '53' => '360',
            '54' => $formattedAmount,
            '58' => 'ID',
            '59' => $merchantName,
            '60' => $merchantCity,
            '61' => '10110',
            '62' => $additionalData,
        ]).'6304';

        return $body.$this->calculateCrc16($body);
    }

    /**
     * @return array{tags: array<string, string>}|null
     */
    private function parseStaticPayload(string $payload): ?array
    {
        $tags = $this->parseTlv($payload);
        if ($tags === null || ! isset($tags['00'], $tags['53'])) {
            return null;
        }

        return ['tags' => $tags];
    }

    /**
     * @return array<string, string>|null
     */
    private function parseTlv(string $data): ?array
    {
        $tags = [];
        $offset = 0;
        $totalLength = strlen($data);

        while ($offset < $totalLength) {
            if ($offset + 4 > $totalLength) {
                return null;
            }

            $tag = substr($data, $offset, 2);
            $lenStr = substr($data, $offset + 2, 2);
            if (! ctype_digit($lenStr)) {
                return null;
            }

            $len = (int) $lenStr;
            $offset += 4;
            if ($offset + $len > $totalLength) {
                return null;
            }

            $tags[$tag] = substr($data, $offset, $len);
            $offset += $len;
        }

        return $tags;
    }

    /**
     * @param  array<string, string>  $tags
     */
    private function serializeTlv(array $tags): string
    {
        $out = '';
        foreach ($tags as $tag => $value) {
            $len = str_pad((string) strlen($value), 2, '0', STR_PAD_LEFT);
            $out .= $tag.$len.$value;
        }

        return $out;
    }

    private function formatTag54Amount(float $amount): string
    {
        $formatted = number_format($amount, 2, '.', '');
        if (str_ends_with($formatted, '.00')) {
            return substr($formatted, 0, -3);
        }

        return rtrim($formatted, '0');
    }

    private function sanitizeAscii(string $value, int $maxLength, string $fallback): string
    {
        $cleaned = preg_replace('/[^A-Za-z0-9 .\-]/', '', trim($value)) ?? '';
        $cleaned = trim($cleaned);
        if ($cleaned === '') {
            $cleaned = $fallback;
        }

        return substr($cleaned, 0, $maxLength);
    }
}

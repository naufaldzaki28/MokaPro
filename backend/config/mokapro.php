<?php

return [
    'tax_rate' => env('MOKAPRO_TAX_RATE', '0.1000'),
    'qris' => [
        'merchant_name' => env('MOKAPRO_QRIS_MERCHANT_NAME', 'MokaPro Coffee'),
        'merchant_city' => env('MOKAPRO_QRIS_MERCHANT_CITY', 'Jakarta'),
        'nmid' => env('MOKAPRO_QRIS_NMID', 'ID1020000000001'),
        'static_payload' => env('MOKAPRO_QRIS_STATIC_PAYLOAD', ''),
        'expiry_seconds' => (int) env('MOKAPRO_QRIS_EXPIRY_SECONDS', 300),
    ],
];

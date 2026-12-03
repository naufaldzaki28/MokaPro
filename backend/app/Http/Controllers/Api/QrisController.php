<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Services\Payments\QrisService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class QrisController extends Controller
{
    public function __construct(private readonly QrisService $qris) {}

    public function generate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.id' => ['required', 'integer', Rule::exists('products', 'id')->where('active', true)],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
        ]);

        $productIds = array_values(array_unique(array_column($validated['items'], 'id')));
        $products = Product::query()
            ->whereIn('id', $productIds)
            ->where('active', true)
            ->get(['id', 'price'])
            ->keyBy('id');

        $subtotal = 0.0;
        foreach ($validated['items'] as $item) {
            $product = $products->get($item['id']);
            if (! $product instanceof Product) {
                throw ValidationException::withMessages([
                    'items' => ['Salah satu produk tidak ditemukan atau nonaktif.'],
                ]);
            }

            $subtotal += ((float) $product->price) * (int) $item['quantity'];
        }

        $taxRate = (float) config('mokapro.tax_rate', '0.1000');
        $tax = round($subtotal * $taxRate, 2);
        $total = round($subtotal + $tax, 2);

        if ($total <= 0) {
            throw ValidationException::withMessages([
                'items' => ['Total transaksi QRIS harus lebih dari 0.'],
            ]);
        }

        $qrisData = $this->qris->generateDynamicQris($total);

        return response()->json([
            'data' => [
                ...$qrisData,
                'subtotal' => number_format($subtotal, 2, '.', ''),
                'tax' => number_format($tax, 2, '.', ''),
            ],
        ]);
    }
}

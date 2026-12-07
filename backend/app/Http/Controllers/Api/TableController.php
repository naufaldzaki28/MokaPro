<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CafeTable;
use App\Models\Order;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class TableController extends Controller
{
    public function index(): JsonResponse
    {
        $occupiedTables = Order::query()
            ->where('type', 'Dine-In')
            ->whereNotIn('status', [Order::STATUS_COMPLETED, Order::STATUS_CANCELLED])
            ->whereNotNull('table_number')
            ->pluck('table_number')
            ->all();

        $occupiedLookup = array_flip($occupiedTables);

        $tables = CafeTable::query()
            ->where('active', true)
            ->orderBy('id')
            ->get(['id', 'code', 'name', 'capacity', 'active'])
            ->map(fn (CafeTable $table): array => [
                'id' => $table->id,
                'code' => $table->code,
                'name' => $table->name,
                'capacity' => $table->capacity,
                'available' => ! isset($occupiedLookup[$table->name]),
            ]);

        return response()->json(['data' => $tables]);
    }

    /**
     * Kosongkan meja secara manual oleh kasir/admin
     */
    public function clear(CafeTable $table): JsonResponse
    {
        $updated = Order::query()
            ->where('type', 'Dine-In')
            ->where('table_number', $table->name)
            ->whereNotIn('status', [Order::STATUS_COMPLETED, Order::STATUS_CANCELLED])
            ->update(['status' => Order::STATUS_COMPLETED]);

        return response()->json([
            'message' => "{$table->name} berhasil dikosongkan.",
            'cleared_orders' => $updated,
        ]);
    }

    /**
     * Daftar semua meja (aktif & nonaktif) untuk halaman Manajemen Meja Admin
     */
    public function adminIndex(): JsonResponse
    {
        $occupiedTables = Order::query()
            ->where('type', 'Dine-In')
            ->whereNotIn('status', [Order::STATUS_COMPLETED, Order::STATUS_CANCELLED])
            ->whereNotNull('table_number')
            ->pluck('table_number')
            ->all();

        $occupiedLookup = array_flip($occupiedTables);

        $tables = CafeTable::query()
            ->orderBy('id')
            ->get(['id', 'code', 'name', 'capacity', 'active'])
            ->map(fn (CafeTable $table): array => [
                'id' => $table->id,
                'code' => $table->code,
                'name' => $table->name,
                'capacity' => $table->capacity,
                'active' => $table->active,
                'occupied' => isset($occupiedLookup[$table->name]),
            ]);

        return response()->json(['data' => $tables]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100', 'unique:tables,name'],
            'capacity' => ['required', 'integer', 'min:1', 'max:50'],
            'active' => ['sometimes', 'boolean'],
        ]);

        $code = 't_' . Str::lower(Str::random(6));

        $table = CafeTable::create([
            'code' => $code,
            'name' => trim($validated['name']),
            'capacity' => $validated['capacity'],
            'active' => $validated['active'] ?? true,
        ]);

        return response()->json([
            'message' => 'Meja baru berhasil ditambahkan.',
            'data' => $table,
        ], 201);
    }

    public function update(Request $request, CafeTable $table): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:100', Rule::unique('tables', 'name')->ignore($table->id)],
            'capacity' => ['sometimes', 'required', 'integer', 'min:1', 'max:50'],
            'active' => ['sometimes', 'boolean'],
        ]);

        $oldName = $table->name;
        $table->update($validated);

        // Jika nama meja diubah, sinkronkan nama meja pada pesanan aktif agar status terisi tidak lepas
        if (isset($validated['name']) && $oldName !== $table->name) {
            Order::query()
                ->where('type', 'Dine-In')
                ->where('table_number', $oldName)
                ->whereNotIn('status', [Order::STATUS_COMPLETED, Order::STATUS_CANCELLED])
                ->update(['table_number' => $table->name]);
        }

        return response()->json([
            'message' => 'Data meja berhasil diperbarui.',
            'data' => $table,
        ]);
    }

    public function destroy(CafeTable $table): JsonResponse
    {
        $isOccupied = Order::query()
            ->where('type', 'Dine-In')
            ->where('table_number', $table->name)
            ->whereNotIn('status', [Order::STATUS_COMPLETED, Order::STATUS_CANCELLED])
            ->exists();

        if ($isOccupied) {
            return response()->json([
                'message' => 'Meja sedang terisi pesanan aktif. Kosongkan meja terlebih dahulu sebelum menghapus.',
            ], 422);
        }

        $table->delete();

        return response()->json([
            'message' => 'Meja berhasil dihapus.',
        ]);
    }
}
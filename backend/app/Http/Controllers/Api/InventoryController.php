<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreRestockRequest;
use App\Models\Product;
use App\Models\Restock;
use App\Services\Inventory\RecipeInventoryService;
use Illuminate\Http\JsonResponse;

class InventoryController extends Controller
{
    public function __construct(private readonly RecipeInventoryService $inventory) {}

    public function index(): JsonResponse
    {
        $summary = $this->inventory->inventorySummary();

        $recipes = Product::query()
            ->where('active', true)
            ->with(['activeRecipe.recipeIngredients.ingredient:id,code,name,unit'])
            ->orderBy('name')
            ->get()
            ->map(function (Product $product): array {
                $recipe = $product->activeRecipe;

                return [
                    'id' => $product->id,
                    'code' => $product->code,
                    'name' => $product->name,
                    'active_recipe' => $recipe === null ? null : [
                        'id' => $recipe->id,
                        'version' => $recipe->version,
                        'ingredients' => $recipe->recipeIngredients
                            ->map(fn ($ri): array => [
                                'ingredient_id' => $ri->ingredient_id,
                                'code' => $ri->ingredient?->code ?? '',
                                'name' => $ri->ingredient?->name ?? 'Bahan',
                                'unit' => $ri->ingredient?->unit ?? '',
                                'quantity' => $ri->quantity,
                            ])
                            ->values()
                            ->all(),
                    ],
                ];
            })
            ->values()
            ->all();

        $recentRestocks = Restock::query()
            ->with(['items.ingredient:id,code,name,unit', 'creator:id,name'])
            ->latest('id')
            ->limit(10)
            ->get()
            ->map(fn (Restock $restock): array => [
                ...$this->restockData($restock),
                'created_by_name' => $restock->creator?->name,
                'created_at' => $restock->created_at?->toIso8601String(),
            ])
            ->values()
            ->all();

        return response()->json([
            ...$summary,
            'recipes' => $recipes,
            'recent_restocks' => $recentRestocks,
        ]);
    }

    public function storeRestock(StoreRestockRequest $request): JsonResponse
    {
        $data = $request->validated();
        $restock = $this->inventory->recordRestock(
            $data['reference'],
            $data['note'] ?? null,
            $data['items'],
            $request->user()->id,
        );

        return response()->json(
            ['data' => $this->restockData($restock)],
            $restock->wasRecentlyCreated ? 201 : 200,
        );
    }

    /**
     * @return array{id: int, reference: string, note: string|null, items: array<int, array<string, int|string>>}
     */
    private function restockData(Restock $restock): array
    {
        return [
            'id' => $restock->id,
            'reference' => $restock->reference,
            'note' => $restock->note,
            'items' => $restock->items
                ->map(fn ($item): array => [
                    'ingredient_id' => $item->ingredient_id,
                    'code' => $item->ingredient->code,
                    'name' => $item->ingredient->name,
                    'unit' => $item->ingredient->unit,
                    'quantity' => $item->quantity,
                ])
                ->values()
                ->all(),
        ];
    }
}

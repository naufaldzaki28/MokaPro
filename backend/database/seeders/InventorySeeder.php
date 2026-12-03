<?php

namespace Database\Seeders;

use App\Models\Ingredient;
use App\Models\Product;
use App\Models\Restock;
use App\Models\User;
use App\Services\Inventory\RecipeInventoryService;
use Illuminate\Database\Seeder;

class InventorySeeder extends Seeder
{
    public function run(): void
    {
        $ingredientSpecs = [
            [
                'code' => 'ING-BEANS-ARABICA',
                'name' => 'Biji Kopi Houseblend (Arabica)',
                'unit' => 'g',
                'minimum_stock' => '500.000',
                'initial_stock' => '2400.000',
            ],
            [
                'code' => 'ING-FRESH-MILK',
                'name' => 'Susu Fresh Milk (UHT)',
                'unit' => 'ml',
                'minimum_stock' => '2000.000',
                'initial_stock' => '8500.000',
            ],
            [
                'code' => 'ING-GULA-AREN',
                'name' => 'Sirup Gula Aren Organik',
                'unit' => 'ml',
                'minimum_stock' => '500.000',
                'initial_stock' => '450.000',
            ],
            [
                'code' => 'ING-MATCHA-POWDER',
                'name' => 'Bubuk Matcha Premium',
                'unit' => 'g',
                'minimum_stock' => '200.000',
                'initial_stock' => '800.000',
            ],
            [
                'code' => 'ING-SINGLE-ORIGIN',
                'name' => 'Biji Kopi Single Origin (V60)',
                'unit' => 'g',
                'minimum_stock' => '200.000',
                'initial_stock' => '1000.000',
            ],
            [
                'code' => 'ING-CROISSANT-RAW',
                'name' => 'Croissant Frozen Stock',
                'unit' => 'pcs',
                'minimum_stock' => '15.000',
                'initial_stock' => '12.000',
            ],
        ];

        $ingredientsByCode = [];
        $restockItems = [];

        foreach ($ingredientSpecs as $spec) {
            $ingredient = Ingredient::query()->firstOrCreate(
                ['code' => $spec['code']],
                [
                    'name' => $spec['name'],
                    'unit' => $spec['unit'],
                    'minimum_stock' => $spec['minimum_stock'],
                    'active' => true,
                ],
            );

            $ingredientsByCode[$spec['code']] = $ingredient;
            $restockItems[] = [
                'ingredient_id' => $ingredient->id,
                'quantity' => $spec['initial_stock'],
            ];
        }

        $actor = User::query()->where('email', 'admin@mokapro.local')->first()
            ?? User::query()->first();

        if (! $actor instanceof User) {
            $this->call(EmployeeSeeder::class);
            $actor = User::query()->where('email', 'admin@mokapro.local')->firstOrFail();
        }

        if (! Restock::query()->where('reference', 'SEED-INIT-RESTOCK')->exists()) {
            app(RecipeInventoryService::class)->recordRestock(
                'SEED-INIT-RESTOCK',
                'Stok awal operasional MokaPro',
                $restockItems,
                $actor->id,
            );
        }

        $recipeSpecs = [
            'SEED-ESPRESSO-DOUBLE' => [
                ['code' => 'ING-BEANS-ARABICA', 'quantity' => '18.000'],
            ],
            'SEED-CAFFE-LATTE' => [
                ['code' => 'ING-BEANS-ARABICA', 'quantity' => '18.000'],
                ['code' => 'ING-FRESH-MILK', 'quantity' => '150.000'],
            ],
            'SEED-KOPI-SUSU-GULA-AREN' => [
                ['code' => 'ING-BEANS-ARABICA', 'quantity' => '18.000'],
                ['code' => 'ING-FRESH-MILK', 'quantity' => '120.000'],
                ['code' => 'ING-GULA-AREN', 'quantity' => '20.000'],
            ],
            'SEED-MATCHA-LATTE' => [
                ['code' => 'ING-MATCHA-POWDER', 'quantity' => '15.000'],
                ['code' => 'ING-FRESH-MILK', 'quantity' => '150.000'],
            ],
            'SEED-V60-SINGLE-ORIGIN' => [
                ['code' => 'ING-SINGLE-ORIGIN', 'quantity' => '15.000'],
            ],
            'SEED-BUTTER-CROISSANT' => [
                ['code' => 'ING-CROISSANT-RAW', 'quantity' => '1.000'],
            ],
        ];

        foreach ($recipeSpecs as $productCode => $lines) {
            $product = Product::query()->where('code', $productCode)->first();
            if (! $product instanceof Product || $product->active_recipe_id !== null) {
                continue;
            }

            $version = ((int) $product->recipes()->max('version')) + 1;
            $recipe = $product->recipes()->create(['version' => $version]);
            $recipe->recipeIngredients()->createMany(array_map(
                fn (array $line): array => [
                    'ingredient_id' => $ingredientsByCode[$line['code']]->id,
                    'quantity' => $line['quantity'],
                ],
                $lines,
            ));
            $product->update(['active_recipe_id' => $recipe->id]);
        }
    }
}

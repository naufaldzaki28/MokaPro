<?php

namespace Tests\Feature;

use App\Models\Ingredient;
use App\Models\Product;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\EmployeeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_employee_seeder_creates_default_accounts_idempotently_and_allows_pin_login(): void
    {
        $this->seed(EmployeeSeeder::class);
        $this->seed(EmployeeSeeder::class);

        $this->assertDatabaseCount('users', 3);

        $expectedAccounts = [
            ['email' => 'admin@mokapro.local', 'role' => 'admin', 'pin' => '345678', 'wrong_pins' => ['123456', '234567', '999999']],
            ['email' => 'kasir@mokapro.local', 'role' => 'cashier', 'pin' => '123456', 'wrong_pins' => ['345678', '234567', '999999']],
            ['email' => 'barista@mokapro.local', 'role' => 'barista', 'pin' => '234567', 'wrong_pins' => ['123456', '345678', '999999']],
        ];

        foreach ($expectedAccounts as $account) {
            $user = User::query()->where('email', $account['email'])->firstOrFail();
            $this->assertTrue($user->active);
            $this->assertTrue($user->hasRole($account['role']));
            $this->assertTrue(Hash::check($account['pin'], $user->pin_hash));
            $this->assertFalse(Hash::check($account['pin'], $user->password));

            $this->getJson('/api/login-options?role='.$account['role'], ['Origin' => 'http://localhost'])
                ->assertOk()
                ->assertJsonFragment(['id' => $user->id, 'name' => $user->name]);

            foreach ($account['wrong_pins'] as $wrongPin) {
                $this->postJson('/api/login', [
                    'employee_id' => $user->id,
                    'role' => $account['role'],
                    'pin' => $wrongPin,
                ], ['Origin' => 'http://localhost'])
                    ->assertUnprocessable()
                    ->assertJsonPath('message', 'Invalid employee or PIN.');

                $this->assertGuest();
            }

            $this->postJson('/api/login', [
                'employee_id' => $user->id,
                'role' => $account['role'],
                'pin' => $account['pin'],
            ], ['Origin' => 'http://localhost'])
                ->assertOk()
                ->assertJsonPath('active_role', $account['role'])
                ->assertJsonPath('employee.id', $user->id);

            $this->postJson('/api/logout', [], ['Origin' => 'http://localhost'])
                ->assertNoContent();
        }
    }

    public function test_database_seeder_populates_employees_products_inventory_and_recipes_idempotently(): void
    {
        $this->seed(DatabaseSeeder::class);
        $this->seed(DatabaseSeeder::class);

        $this->assertDatabaseCount('users', 3);
        $this->assertDatabaseCount('products', 6);
        $this->assertDatabaseCount('categories', 4);
        $this->assertDatabaseCount('ingredients', 6);
        $this->assertDatabaseCount('restocks', 1);
        $this->assertDatabaseCount('recipes', 6);

        $this->assertDatabaseHas('ingredients', [
            'code' => 'ING-BEANS-ARABICA',
            'actual_quantity' => '2400.000',
        ]);
        $this->assertDatabaseHas('ingredients', [
            'code' => 'ING-FRESH-MILK',
            'actual_quantity' => '8500.000',
        ]);

        $latte = Product::query()->where('code', 'SEED-CAFFE-LATTE')->firstOrFail();
        $this->assertNotNull($latte->active_recipe_id);

        $cashier = User::query()->where('email', 'kasir@mokapro.local')->firstOrFail();
        $this->actingAs($cashier)->withSession(['active_role' => 'cashier']);

        $this->postJson('/api/orders', [
            'type' => 'Takeaway',
            'payment_method' => 'cash',
            'items' => [
                ['id' => $latte->id, 'quantity' => 1],
            ],
        ], ['Origin' => 'http://localhost'])
            ->assertCreated()
            ->assertJsonPath('data.total', '30800.00');

        $beans = Ingredient::query()->where('code', 'ING-BEANS-ARABICA')->firstOrFail();
        $milk = Ingredient::query()->where('code', 'ING-FRESH-MILK')->firstOrFail();

        $this->assertSame('2382.000', $beans->actual_quantity);
        $this->assertSame('8350.000', $milk->actual_quantity);
    }
}

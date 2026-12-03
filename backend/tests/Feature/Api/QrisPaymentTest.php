<?php

namespace Tests\Feature\Api;

use App\Models\Role;
use App\Models\User;
use App\Services\Payments\QrisService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class QrisPaymentTest extends TestCase
{
    use RefreshDatabase;

    public function test_qris_service_generates_valid_emvco_payload_with_valid_crc16_in_sandbox_mode(): void
    {
        config([
            'mokapro.qris.static_payload' => '',
            'mokapro.qris.merchant_name' => 'MokaPro Coffee',
            'mokapro.qris.merchant_city' => 'Jakarta',
        ]);

        $service = app(QrisService::class);
        $result = $service->generateDynamicQris(30800.00, 'QRIS-TEST-001');

        $this->assertSame('sandbox', $result['mode']);
        $this->assertSame('QRIS-TEST-001', $result['reference']);
        $this->assertSame('30800.00', $result['amount']);
        $this->assertStringStartsWith('000201010212', $result['payload']);
        $this->assertStringContainsString('5303360', $result['payload']);
        $this->assertStringContainsString('540530800', $result['payload']);
        $this->assertStringContainsString('5802ID', $result['payload']);
        $this->assertTrue($service->verifyCrc16($result['payload']));
    }

    public function test_qris_service_converts_static_merchant_qris_to_dynamic_with_exact_amount_and_valid_crc16(): void
    {
        $service = app(QrisService::class);
        $staticBody = '00020101021126440014ID.CO.QRIS.WWW01159360091430000010303UMI5204581453033605802ID5912Kedai Contoh6007Bandung6304';
        $staticPayload = $staticBody.$service->calculateCrc16($staticBody);

        config(['mokapro.qris.static_payload' => $staticPayload]);

        $result = $service->generateDynamicQris(27500.00, 'QRIS-MERCH-01');

        $this->assertSame('merchant', $result['mode']);
        $this->assertSame('Kedai Contoh', $result['merchant_name']);
        $this->assertSame('Bandung', $result['merchant_city']);
        $this->assertStringContainsString('010212', $result['payload']);
        $this->assertStringContainsString('540527500', $result['payload']);
        $this->assertTrue($service->verifyCrc16($result['payload']));
    }

    public function test_qris_generate_endpoint_calculates_authoritative_total_and_enforces_roles(): void
    {
        config(['mokapro.tax_rate' => '0.1000']);

        $this->asRole('admin');
        $category = $this->postJson('/api/admin/categories', [
            'name' => 'Coffee',
        ], ['Origin' => 'http://localhost'])->assertCreated()->json('data');

        $product = $this->postJson('/api/admin/products', [
            'code' => 'LATTE-QRIS',
            'name' => 'Caffe Latte',
            'category_id' => $category['id'],
            'price' => '25000.00',
        ], ['Origin' => 'http://localhost'])->assertCreated()->json('data');

        // Guest rejected
        $this->app['auth']->forgetGuards();
        $this->withSession([])->postJson('/api/payments/qris/generate', [
            'items' => [['id' => $product['id'], 'quantity' => 1]],
        ], ['Origin' => 'http://localhost'])->assertUnauthorized();

        // Barista rejected
        $this->asRole('barista')
            ->postJson('/api/payments/qris/generate', [
                'items' => [['id' => $product['id'], 'quantity' => 1]],
            ], ['Origin' => 'http://localhost'])
            ->assertForbidden();

        // Cashier allowed: 2 * 25000 = 50000 subtotal + 5000 tax = 55000.00
        $response = $this->asRole('cashier')
            ->postJson('/api/payments/qris/generate', [
                'items' => [['id' => $product['id'], 'quantity' => 2]],
            ], ['Origin' => 'http://localhost'])
            ->assertOk()
            ->assertJsonPath('data.subtotal', '50000.00')
            ->assertJsonPath('data.tax', '5000.00')
            ->assertJsonPath('data.amount', '55000.00')
            ->assertJsonPath('data.mode', 'sandbox');

        $payload = $response->json('data.payload');
        $this->assertTrue(app(QrisService::class)->verifyCrc16($payload));
        $this->assertStringContainsString('540555000', $payload);
    }

    public function test_order_checkout_persists_qris_payment_reference(): void
    {
        $this->asRole('admin');
        $category = $this->postJson('/api/admin/categories', [
            'name' => 'Food',
        ], ['Origin' => 'http://localhost'])->assertCreated()->json('data');

        $product = $this->postJson('/api/admin/products', [
            'code' => 'CAKE-01',
            'name' => 'Cheesecake',
            'category_id' => $category['id'],
            'price' => '30000.00',
        ], ['Origin' => 'http://localhost'])->assertCreated()->json('data');

        $this->asRole('cashier');
        $this->postJson('/api/orders', [
            'type' => 'Takeaway',
            'payment_method' => 'qris',
            'payment_reference' => 'QRIS-20261203-ABCD',
            'items' => [
                ['id' => $product['id'], 'quantity' => 1],
            ],
        ], ['Origin' => 'http://localhost'])
            ->assertCreated()
            ->assertJsonPath('data.payment_method', 'qris')
            ->assertJsonPath('data.payment_reference', 'QRIS-20261203-ABCD');

        $this->assertDatabaseHas('orders', [
            'payment_method' => 'qris',
            'payment_reference' => 'QRIS-20261203-ABCD',
        ]);

        $this->getJson('/api/orders', ['Origin' => 'http://localhost'])
            ->assertOk()
            ->assertJsonPath('data.0.payment_reference', 'QRIS-20261203-ABCD');
    }

    private function asRole(string $role): static
    {
        $employee = User::factory()->create();
        $employee->roles()->attach(Role::query()->where('code', $role)->firstOrFail());

        return $this->actingAs($employee->fresh())
            ->withSession(['active_role' => $role]);
    }
}

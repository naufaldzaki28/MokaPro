<?php

namespace Database\Seeders;

use App\Http\Controllers\Api\SessionController;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use InvalidArgumentException;

class EmployeeSeeder extends Seeder
{
    public function run(): void
    {
        $roleDefinitions = [
            'cashier' => 'Cashier',
            'barista' => 'Barista',
            'admin' => 'Admin',
        ];

        $roles = [];
        foreach ($roleDefinitions as $code => $name) {
            $roles[$code] = Role::query()->firstOrCreate(
                ['code' => $code],
                ['name' => $name],
            );
        }

        $accounts = [
            [
                'name' => 'Pengelola 01',
                'email' => 'admin@mokapro.local',
                'role' => 'admin',
                'pin' => (string) env('MOKAPRO_SEED_ADMIN_PIN', '345678'),
            ],
            [
                'name' => 'Kasir 01',
                'email' => 'kasir@mokapro.local',
                'role' => 'cashier',
                'pin' => (string) env('MOKAPRO_SEED_CASHIER_PIN', '123456'),
            ],
            [
                'name' => 'Barista 01',
                'email' => 'barista@mokapro.local',
                'role' => 'barista',
                'pin' => (string) env('MOKAPRO_SEED_BARISTA_PIN', '234567'),
            ],
        ];

        $seededInfo = [];

        foreach ($accounts as $account) {
            if (! preg_match('/\A[0-9]{6,12}\z/', $account['pin'])) {
                throw new InvalidArgumentException("Seeded PIN for {$account['email']} must be 6-12 digits.");
            }

            $user = User::query()->where('email', $account['email'])->first();

            if (! $user instanceof User) {
                $user = new User;
                $user->forceFill([
                    'name' => $account['name'],
                    'email' => $account['email'],
                    'password' => Hash::make(Str::random(64)),
                    'pin_hash' => Hash::make($account['pin']),
                    'active' => true,
                ])->save();
            } else {
                $user->forceFill([
                    'name' => $account['name'],
                    'pin_hash' => Hash::make($account['pin']),
                    'active' => true,
                ])->save();
            }

            $user->roles()->sync([$roles[$account['role']]->id]);
            SessionController::clearLoginLockout($user->id);

            $seededInfo[] = "{$account['name']} ({$account['role']}, {$account['email']}, PIN: {$account['pin']})";
        }

        if ($this->command !== null) {
            $this->command->info('Akun karyawan default siap digunakan:');
            foreach ($seededInfo as $line) {
                $this->command->line("  - {$line}");
            }
        }
    }
}

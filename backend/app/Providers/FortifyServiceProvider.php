<?php

namespace App\Providers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\ServiceProvider;
use Laravel\Fortify\Contracts\LoginResponse;
use Laravel\Fortify\Contracts\LogoutResponse;
use Laravel\Fortify\Fortify;

class FortifyServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        Fortify::ignoreRoutes();
    }

    public function boot(): void
    {
        Fortify::authenticateUsing(function (Request $request): ?User {
            $employeeId = (int) $request->input('employee_id');
            $roleCode = (string) $request->input('role', '');
            $pin = (string) $request->input('pin', '');

            if ($employeeId < 1 || $roleCode === '' || $pin === '') {
                return null;
            }

            $employee = User::query()
                ->whereKey($employeeId)
                ->where('active', true)
                ->first();

            if (! $employee instanceof User) {
                return null;
            }

            if (! $employee->hasRole($roleCode) || $employee->pin_hash === null) {
                return null;
            }

            return Hash::check($pin, $employee->pin_hash) ? $employee : null;
        });

        $this->app->singleton(LoginResponse::class, fn (): LoginResponse => new class implements LoginResponse
        {
            public function toResponse($request)
            {
                /** @var User $employee */
                $employee = $request->user();

                return response()->json([
                    'employee' => [
                        'id' => $employee->id,
                        'name' => $employee->name,
                    ],
                    'active_role' => $request->session()->get('active_role'),
                ]);
            }
        });

        $this->app->singleton(LogoutResponse::class, fn (): LogoutResponse => new class implements LogoutResponse
        {
            public function toResponse($request)
            {
                return response()->json([], 204);
            }
        });
    }
}

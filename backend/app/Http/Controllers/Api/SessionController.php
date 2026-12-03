<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\LoginRequest;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pipeline\Pipeline;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Laravel\Fortify\Actions\AttemptToAuthenticate;
use Laravel\Fortify\Actions\PrepareAuthenticatedSession;
use Laravel\Fortify\Contracts\LoginResponse;
use Laravel\Fortify\Contracts\LogoutResponse;

class SessionController extends Controller
{
    private const FAILURE_LIMIT = 5;

    private const FAILURE_DECAY_SECONDS = 900;

    public function loginOptions(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'role' => ['required', 'string', Rule::in(Role::CODES)],
        ]);

        $employees = User::query()
            ->where('active', true)
            ->whereHas('roles', fn ($query) => $query->where('code', $validated['role']))
            ->orderBy('name')
            ->get(['id', 'name']);

        return response()->json(['data' => $employees]);
    }

    public function store(LoginRequest $request, LoginResponse $loginResponse): JsonResponse
    {
        $employeeId = (int) $request->validated('employee_id');
        $roleCode = $request->validated('role');
        $failureKey = $this->failureKey($employeeId);
        $lockoutKey = $this->lockoutKey($employeeId);

        if (RateLimiter::tooManyAttempts($lockoutKey, 1)) {
            $this->rejectCredentials();
        }

        try {
            app(Pipeline::class)
                ->send($request)
                ->through([
                    AttemptToAuthenticate::class,
                    PrepareAuthenticatedSession::class,
                ])
                ->then(function (Request $authenticatedRequest) use ($failureKey, $lockoutKey, $roleCode): void {
                    RateLimiter::clear($failureKey);
                    RateLimiter::clear($lockoutKey);
                    $authenticatedRequest->session()->put('active_role', $roleCode);
                });
        } catch (ValidationException) {
            if (RateLimiter::hit($failureKey, self::FAILURE_DECAY_SECONDS) >= self::FAILURE_LIMIT) {
                RateLimiter::hit($lockoutKey, self::FAILURE_DECAY_SECONDS);
            }

            $this->rejectCredentials();
        }

        /** @var JsonResponse $response */
        $response = $loginResponse->toResponse($request);

        return $response;
    }

    public function show(Request $request): JsonResponse
    {
        /** @var User $employee */
        $employee = $request->user();

        if (! $employee->active) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        return response()->json([
            'employee' => [
                'id' => $employee->id,
                'name' => $employee->name,
            ],
            'active_role' => $request->session()->get('active_role'),
        ]);
    }

    public function config(): JsonResponse
    {
        return response()->json([
            'tax_rate' => (string) config('mokapro.tax_rate', '0.1000'),
        ]);
    }

    public function destroy(Request $request, LogoutResponse $logoutResponse): JsonResponse
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        /** @var JsonResponse $response */
        $response = $logoutResponse->toResponse($request);

        return $response;
    }

    public static function clearLoginLockout(int $employeeId): void
    {
        $hash = hash('sha256', (string) $employeeId);
        RateLimiter::clear('pin-login:failures:'.$hash);
        RateLimiter::clear('pin-login:lockout:'.$hash);
    }

    private function failureKey(int $employeeId): string
    {
        return 'pin-login:failures:'.hash('sha256', (string) $employeeId);
    }

    private function lockoutKey(int $employeeId): string
    {
        return 'pin-login:lockout:'.hash('sha256', (string) $employeeId);
    }

    private function rejectCredentials(): never
    {
        throw ValidationException::withMessages([
            'credentials' => ['Invalid employee or PIN.'],
        ]);
    }
}

<?php

return [
    'guard' => 'web',
    'passwords' => 'users',
    'username' => 'employee_id',
    'email' => 'email',
    'lowercase_usernames' => false,
    'home' => '/',
    'prefix' => '',
    'domain' => null,
    'middleware' => ['web'],
    'limiters' => [
        'login' => null,
        'two-factor' => null,
    ],
    'views' => false,
    'features' => [],
];

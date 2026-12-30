<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/app/Core/Response.php';
Response::error('Legacy endpoint disabled. Use api/mia_auth.php.', 410);

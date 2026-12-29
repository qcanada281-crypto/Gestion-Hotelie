<?php
// Assignment correspondence shares the same access, session and CSRF checks.
if (($_GET['resource'] ?? '') === 'messages') {
    require dirname(__DIR__, 2) . '/api/mia_incident_chat.php';
    return;
}
require dirname(__DIR__, 2) . '/api/mia_guest_assignment.php';

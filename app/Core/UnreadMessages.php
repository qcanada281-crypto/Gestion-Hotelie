<?php
declare(strict_types=1);

function unreadMessageSummary(PDO $pdo, int $uid, int $eid, bool $manager): array
{
    $summary = $pdo->prepare('SELECT COUNT(*) AS unread_count,COALESCE(MAX(m.id),0) AS latest_unread_id FROM incident_messages m
        JOIN incident_conversations c ON c.id=m.conversation_id
        JOIN guest_emergency_requests g ON g.id=c.guest_request_id AND g.establishment_id=c.establishment_id
        JOIN users assigned ON assigned.id=c.assigned_user_id
        LEFT JOIN incident_message_reads r ON r.conversation_id=c.id AND r.user_id=?
        WHERE c.establishment_id=? AND (?=1 OR c.assigned_user_id=?)
          AND m.sender_user_id<>? AND m.id>COALESCE(r.last_read_message_id,0)');
    $summary->execute([$uid,$eid,(int)$manager,$uid,$uid]);
    $row=$summary->fetch();
    return ['unread_count'=>(int)$row['unread_count'],'latest_unread_id'=>(int)$row['latest_unread_id']];
}

WITH toDateTime('2026-12-14 00:00:00', 'UTC') AS week_start,
     week_start + INTERVAL 7 DAY AS week_end
SELECT
    splitByChar(':', session_id)[2] AS workspace_id,
    countIf(captured_at >= week_start AND captured_at < week_end) AS successful_calls,
    uniqExactIf(session_id, captured_at >= week_start AND captured_at < week_end) AS sessions,
    countIf(captured_at < week_start) > 0 AS active_previous_week,
    countIf(captured_at >= week_end) > 0 AS returned_next_week
FROM mcp_events
WHERE organization_id = 'analytics-owner-id'
    AND project_id = 'analytics-project-id'
    AND server_name = 'notra'
    AND method = 'tools/call'
    AND status = 'ok'
    AND match(session_id, '^ws:[A-Za-z0-9_-]{1,60}:(oauth|key-[A-Za-z0-9_-]{22}):[0-9a-f-]{36}$')
    AND captured_at >= week_start - INTERVAL 7 DAY
    AND captured_at < week_end + INTERVAL 7 DAY
GROUP BY workspace_id
HAVING successful_calls > 0
ORDER BY successful_calls DESC, workspace_id

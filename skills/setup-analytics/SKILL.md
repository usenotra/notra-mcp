---
name: setup-analytics
description: "How to install Notra website analytics (notra.js), AI crawler and referral tracking, and MCP server analytics in a codebase end to end with the Notra MCP tools, including getting the tracking token into the env file without it passing through the chat and checking that events arrive."
---

# Set up Notra analytics

Install Notra tracking in the codebase you are working in, end to end. Notra records three kinds of traffic, each installed separately:

- **Website analytics**: human page views with the notra.js script. It needs only a public web key, which is safe in page HTML.
- **AI traffic**: AI crawlers fetching pages and visits from AI answers, with the server tracker (`@usenotra/sdk`) or a log drain. It needs the tracking token.
- **MCP analytics**: requests to the user's own MCP server, with the MCP tracker. It needs the tracking token.

Ask the user which ones they want if they didn't say. Most sites want website analytics and AI traffic.

## 1. Pick the project

Call `whoami` to confirm the workspace, then `list_projects`. Projects don't list their website, so match each project's `brandSettingsId` to the `websiteUrl` of the identity from `list_brand_identities` when this connection has that tool. Without it, show the user the project names and ask which one is the site in this codebase. Ask as well when more than one could match. Only when the user confirms that none is for this site, ask for its URL and call `create_project` with `analytics_only` true, a `name` and the URL as `website_url`. That needs no GEO plan and runs no analysis or scans.

## 2. Get the install instructions

Work out how the site is served: read the package manifest and the framework config. Call `get_geo_ingest_setup` with the `project_id`, and with `framework` when the server runs one of next, nuxt, netlify, tanstack, astro, sveltekit or reactRouter. Then follow the matching prompt in `agentPrompts`:

- `agentPrompts.script` installs notra.js with the project's web key. It is missing when website analytics isn't enabled for the workspace; tell the user.
- `agentPrompts.server` installs the server tracker for the framework. It checks how live requests are served first and falls back to a log drain for static hosting.
- `agentPrompts.cloudflare` sets up a Cloudflare Logpush job, for sites proxied through Cloudflare.
- `agentPrompts.mcp.http` or `agentPrompts.mcp.stdio` adds the MCP tracker, by the server's transport.

Each prompt links its guide in `docs`. Change only what the prompt asks for, and keep the user's code style. Where a prompt says to ask the user for the value of `NOTRA_GEO_TOKEN`, follow step 3 instead.

## 3. Add the tracking token

The server tracker, log drains and the MCP tracker read the token from `NOTRA_GEO_TOKEN`. notra.js doesn't need it. The token is a write credential, so the Notra MCP server never returns it and you must never print, log, commit or hardcode it, or ask the user to paste it into the chat.

Call `request_geo_tracking_token` with the `project_id` and the env file the code reads as `env_file`, such as `.env.local`. It shows the user a link to the project's Tracking settings, and its returned `command` writes the token to the env file without printing it, such as `npx -y notra@latest geo traffic token --org <slug> --project <projectId> --save-env <file>`. Run the returned command from the repository root when you can run shell commands and the notra CLI is signed in; otherwise give the user the link and the command. Check that the env file is ignored by git. Then remind the user to add `NOTRA_GEO_TOKEN` at their hosting provider too.

## 4. Deploy and check

Events only count on the project's domains, and notra.js doesn't run on localhost, so the user has to deploy first. Then call `get_geo_tracking_status`:

- `web.detected` turns true after the first notra.js page view. Ask the user to open the deployed site once.
- `agent.detected` turns true after the first AI crawler request. Crawlers visit on their own schedule, so it can take hours on a quiet site even when the install is correct. Say so instead of treating it as a failure.
- `mcp.detected` turns true after the MCP server's first reported request. Events arrive in batches every few minutes.
- `rejectedHosts` lists hosts whose events arrived with this project's token or key but were dropped because the host isn't tracked. If a host belongs to the site, such as a second domain, confirm with the user and call `add_geo_tracked_domain`. A project created with `analytics_only` can't store extra domains yet; tell the user to set up GEO tracking first.

## 5. Wrap up

Tell the user what you installed, which files changed, what is still waiting for its first event, and where to read the numbers: `get_geo_web_analytics` for website analytics, `get_geo_traffic_overview` for AI traffic and `get_geo_mcp_analytics` for MCP analytics.

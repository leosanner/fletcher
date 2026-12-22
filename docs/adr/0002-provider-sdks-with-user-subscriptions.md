# Provider SDKs with the user's own subscriptions

Fletcher talks to Claude and Codex through their official SDKs, using the user's own subscription logins, because it is first a personal tool and should not require API billing. Anthropic's [Agent SDK docs](https://code.claude.com/docs/en/agent-sdk/overview) say third-party developers may not offer claude.ai login in their products without approval, so this must be checked again before others use Fletcher. Keeping each SDK behind a provider adapter limits the cost of changing it.

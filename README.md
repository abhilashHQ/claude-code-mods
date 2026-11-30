# claude-code-mods

Small mods for Claude Code.

## cache-status

Puts one line above the prompt telling you if the session's prompt cache is still warm and what your next message will roughly cost:

```
● Cache warm · 59 min left · next message ~$0.11
```

- Green while warm with minutes left, red once it's cold.
- TTL comes from how the last response actually wrote the cache (5m or 1h), not a guess.
- Works on resumed chats too: on startup it reads the last main-thread response from the transcript, so you see the state before typing anything.
- Next-message cost = current context priced as a cache read (warm) or a cache write (cold), from a hardcoded list-price table. It skips the reply itself, so treat it as a rough floor. Fast mode and Bedrock/Vertex pricing aren't covered.

### Install

At the prompt of a terminal session:

```
/plugin install cache-status --marketplace abhilashHQ/claude-code-mods
```

From a shell:

```
claude plugin install cache-status --marketplace abhilashHQ/claude-code-mods
```

Answer `y` to add the marketplace, then pick a scope (user scope loads it in every session).

In the desktop app, where `/plugin` doesn't run: click + next to the prompt box, then Plugins, Add marketplace with `abhilashHQ/claude-code-mods`, then Add plugin.

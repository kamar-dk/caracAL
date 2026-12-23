# Adventure Land TODO
 
Format: `- [ ]` open, `- [x]` done. Edit the file by hand, one line per task.

## Dashboard ideas
### Cheap
- [ ] Alerts: died, sitting still, out of potions, inventory almost full, disconnected
- [ ] Overview strip with one row per character in the top, for all pages
### Medium
- [ ] Net worth: gold + bank gold + item value, with a chart
- [ ] Item search across inventories, gear and bank (bank search)
- [ ] Log viewer: last `game_log` and error lines per character
- [ ] History charts for XP/h and gold/h
- [ ] Server events and rare spawns card (check what the game exposes first)
### Bigger
- [ ] Commands from the dashboard (token + `dashboard.allow_commands`, off by default)
- [ ] Start/stop controls per character
 
## Data collection (decided: Supabase, local JSONL as the real copy)
- [ ] Design the schema: `loot`, `upgrades`, kill counters per monster per day
- [ ] Collector writes JSONL per machine per day, then uploads to Supabase
- [ ] Service key only in the collector, never in the Angular app or the repo
- [ ] Regular backup (the Free plan has none) and handling of upload errors / a paused project
 

 ## Sort later
 - [ ] If you kill bosses often, you could have a boss schedule tab.  For things like Franky, Witch's Cipher, server events
-  Count how many goo's pass by your spawn
- During events (e.g. franky), track which players do not show up and automate messaging, asking them why they didn't come
- If somebody else heals your characters, track that. Non-consensual healing can be considered problematic
- I see you only track stats for your characters. That makes the dashboard useless for everybody else. Track everything
- Cosmetics planner, gear planner, a way to send commands or change actions on your characters, feature toggling, combat simulation, farming results (loot results, kill speed, dps, hps), item tracking (e.g. you looted 85 fireblades, lost 43 +4 fireblades, lost 17 +7 fireblades, and spent X gold doing all that...)
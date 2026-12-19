# Riot Games Data Dragon images

The champion portraits (`16.20.1/champion/*.png`) and the Summoner's Rift minimap (`16.20.1/map/map11.png`) come from
[Riot Games’ Data Dragon](https://developer.riotgames.com/docs/lol), version 16.20.1. The [en_US](https://ddragon.leagueoflegends.com/cdn/16.20.1/data/en_US/champion.json) and [ko_KR](https://ddragon.leagueoflegends.com/cdn/16.20.1/data/ko_KR/champion.json) champion lists define the roster. The rights to these images belong to Riot Games; they are **not** covered by the
MIT licence of this project's code. They are shown only to identify champions and the map in the demo with virtual games.

There is one portrait for each of the 173 champions in `src/champions/catalog.ts` (34 appear in the virtual games); `npm run champions:verify -- <folder>` checks the files against the Data Dragon champion lists. Each file is the `<id>.png` of Data Dragon 16.20.1 (128×128), unchanged. A champion whose image fails to load is shown by its name and role instead. Nothing here is GRID data, and the app never fetches images at run time.

Draft Prep isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in
producing or managing Riot Games properties. Riot Games and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

Cloud9 Draft Prep was created under Riot Games' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.

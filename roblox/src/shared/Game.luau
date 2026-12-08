--!nonstrict
-- The word graph and Dojo data, built once and shared by the server and every client.
local Rules = require("./Rules")
local Score = require("./Score")
local Daily = require("./Daily")

local function chunks(s: string): { string }
	local r = table.create(#s // 4)
	for i = 1, #s, 4 do
		table.insert(r, string.sub(s, i, i + 3))
	end
	return r
end
-- Generated data stores each word list as one string and the key order of each table in `_k`.
local function decode(o)
	for k, v in o do
		if k == "_k" then
			continue
		elseif type(v) == "string" then
			if k ~= "root" then
				o[k] = chunks(v)
			end
		else
			decode(v)
		end
	end
	return o
end

local Game = {}
Game.words = chunks(require("./Data/Words"))
Game.graph = Rules.build(Game.words)
Game.dojo = decode(require("./Data/Dojo"))
Game.dailyPool = chunks(require("./Data/DailyPool"))
Game.layout = require("./Data/Graph")

-- Start words in alphabetical order: the order of the Unlimited progress string.
Game.sorted = table.clone(Game.graph.starts)
table.sort(Game.sorted)
Game.sortedIndex = {}
for i, w in Game.sorted do
	Game.sortedIndex[w] = i
end

-- Sets that earn Dojo XP, keyed the same way as the website's saved progress.
local d, sets = Game.dojo, {}
for _, tier in d.lessons._k do
	for _, k in d.lessons[tier]._k do
		sets["lessons." .. k] = d.lessons[tier][k]
	end
end
for _, k in d.drills._k do
	sets["drills." .. k] = d.drills[k]
end
for _, k in d.openings._k do
	sets["openings." .. k] = d.openings[k]
end
local eg, seen = {}, {}
for _, g in d.endgames._k do
	for _, w in d.endgames[g].all do
		if not seen[w] then
			seen[w] = true
			table.insert(eg, w)
		end
	end
end
sets.eg = eg
Game.sets = sets
Game.xpTable = Score.xpTable(sets, Game.graph.dist)

function Game.dailyWord(n: number): string
	return Daily.word(Game.dailyPool, n, function(w)
		return Game.graph.dist[w] ~= nil
	end)
end

return Game

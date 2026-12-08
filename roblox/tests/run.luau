-- Replays roblox/tests/vectors.json (recorded from the website's code) through the Luau rules.
-- usage: lune run roblox/tests/run.luau     (from the repository root)
local fs = require("@lune/fs")
local serde = require("@lune/serde")
local process = require("@lune/process")
local Rules = require("../src/shared/Rules")
local Score = require("../src/shared/Score")
local Daily = require("../src/shared/Daily")
local Lobby = require("../src/shared/Lobby")

local V = serde.decode("json", fs.readFile("roblox/tests/vectors.json"))
local fails, checks = 0, 0
local function same(a, b)
	if type(a) ~= type(b) then
		return false
	end
	if type(a) ~= "table" then
		return a == b
	end
	for k, v in a do
		if not same(v, b[k]) then
			return false
		end
	end
	for k in b do
		if a[k] == nil then
			return false
		end
	end
	return true
end
local function eq(got, want, what)
	checks += 1
	if not same(got, want) then
		fails += 1
		print("FAIL " .. what .. "\n  got  " .. serde.encode("json", got) .. "\n  want " .. serde.encode("json", want))
	end
end
local function chunks(s)
	local r = {}
	for i = 1, #s, 4 do
		table.insert(r, string.sub(s, i, i + 3))
	end
	return r
end

-- Rules against the website's word list.
local web = {}
for w in string.gmatch(string.upper(fs.readFile("words.txt")), "%a+") do
	if #w == 4 then
		table.insert(web, w)
	end
end
local G = Rules.build(web)
local R = V.rules
local reach = 0
for _ in G.dist do
	reach += 1
end
eq(reach, R.reach, "reachable words")
eq(#G.starts, R.starts, "start words")
eq({ table.unpack(G.starts, 1, 40) }, R.startsHead, "start word order")
for _, s in R.sample do
	eq(G.dist[s.w], s.d, "dist " .. s.w)
	eq(G.next[s.w], s.next, "next " .. s.w)
	eq(Rules.closer(G, s.w), s.closer, "closer " .. s.w)
	eq(Rules.lines(G, s.w, 5).total, s.lines, "lines " .. s.w)
end
local pool = {}
for _, w in G.starts do
	if G.dist[w] >= 4 and G.dist[w] <= 7 then
		table.insert(pool, w)
	end
end
table.sort(pool)
for i, w in R.daily do
	eq(Daily.word(pool, (i - 1) * 7 + 1), w, "daily word " .. i)
end
for _, d in R.days do
	eq(Daily.dayNo(d[1]), d[2], "day number at " .. d[1])
end

-- Scores.
local dojo = serde.decode("json", fs.readFile("public/dojo.json"))
local sets = {}
for _, tier in dojo.lessons do
	for k, ws in tier do
		sets["lessons." .. k] = ws
	end
end
for k, ws in dojo.drills do
	sets["drills." .. k] = ws
end
for k, ws in dojo.openings do
	sets["openings." .. k] = ws
end
local eg, seen = {}, {}
for _, g in dojo.endgames do
	for _, w in g.all do
		if not seen[w] then
			seen[w] = true
			table.insert(eg, w)
		end
	end
end
sets.eg = eg
local T = Score.xpTable(sets, G.dist)
eq(T.total, R.xp.total, "xp total")
eq(Score.dojoXp(T, R.xp.st), R.xp.value, "dojo xp")
for _, u in R.unlimited do
	eq(Score.unlimited(u.u, u.n), u.r, "unlimited")
end
for _, p in R.party do
	eq(Score.party(p.s), p.v, "party score")
end

-- Games: the same moves through the Luau lobby must give the same rounds.
for _, g in V.games do
	local now, timers, pick = 0, {}, nil
	local last = {}
	local env = {
		graph = G,
		now = function()
			return now
		end,
		setTimeout = function(ms, fn)
			local t = { at = now + ms, fn = fn }
			table.insert(timers, t)
			return t
		end,
		clearTimeout = function(t)
			local i = table.find(timers, t)
			if i then
				table.remove(timers, i)
			end
		end,
		send = function(key, m)
			if m.t == "state" then
				last[key] = m
			end
		end,
		random = function(n)
			if n == #G.starts and pick then
				return table.find(G.starts, pick)
			end
			return 1 + (now + 7) % n
		end,
	}
	local function fire()
		table.sort(timers, function(a, b)
			return a.at < b.at
		end)
		local t = table.remove(timers, 1)
		assert(t, g.name .. ": no timer to fire")
		now = t.at
		t.fn()
	end
	local H = Lobby.newHost(env)
	local l = H.create(1, { name = "A", userId = 1 })
	for i = 2, g.n do
		H.join(i, { name = "P" .. i, userId = i }, l.code)
	end
	H.handle(1, { t = "settings", settings = g.settings })
	eq(last[1].settings.target, g.lobbyTarget, g.name .. ": lobby target")
	local ids = {}
	for i, p in last[1].players do
		ids[p.id] = i - 1
	end
	pick = g.rounds[1].start
	H.handle(1, { t = "start" })
	for r, round in g.rounds do
		fire() -- countdown
		eq(last[1].state, "playing", g.name .. " round " .. r .. ": playing")
		eq(last[1].startWord, round.start, g.name .. " round " .. r .. ": start word")
		for _, op in round.ops do
			now += 100
			if op.t == "timer" then
				if last[1].state == "playing" then
					fire()
				end
			else
				H.handle(op.p + 1, op)
			end
		end
		local s, e = last[1], round["end"]
		local winners = {}
		for _, id in s.winners do
			table.insert(winners, ids[id])
		end
		table.sort(winners)
		local players = {}
		for i, p in s.players do
			players[i] = { score = p.score, roundPoints = p.roundPoints, status = p.status, count = p.count, path = p.path }
		end
		eq({
			state = s.state, round = s.round, gameOver = s.gameOver, winners = winners, shortest = s.shortest, target = s.settings.target,
			first = if s.first then { p = ids[s.first.id], len = s.first.len } else nil, players = players,
		}, { state = e.state, round = e.round, gameOver = e.gameOver, winners = e.winners, shortest = e.shortest, target = e.target, first = e.first, players = e.players }, g.name .. " round " .. r)
		pick = if g.rounds[r + 1] then g.rounds[r + 1].start else nil
		if s.gameOver then
			fire()
			eq(last[1].state, "gameEnd", g.name .. ": game end")
			local final = {}
			for i, p in last[1].players do
				local st = table.clone(p.stats)
				st.time = nil
				st.best = nil
				final[i] = st
			end
			eq(final, g.final, g.name .. ": final stats")
			break
		elseif g.rounds[r + 1] then
			fire() -- next round
		end
	end
end

-- The Roblox word list: every start word must reach POOP, and no removed word may appear anywhere.
local words = chunks(require("../src/shared/Data/Words"))
local RG = Rules.build(words)
local removed = {}
for w in string.gmatch(fs.readFile("roblox/removed-words.txt"), "[^\n]+") do
	if string.match(w, "^%u%u%u%u$") then
		removed[w] = true
	end
end
for _, w in words do
	eq(removed[w], nil, "removed word in list " .. w)
end
for _, w in RG.starts do
	local p = Rules.pathFrom(RG, w)
	checks += 1
	if #p - 1 ~= RG.dist[w] or p[#p] ~= "POOP" then
		fails += 1
		print("FAIL path " .. w)
	end
end
local function scan(o, where)
	if type(o) == "string" then
		for _, w in chunks(o) do
			checks += 1
			if not (RG.dist[w] and RG.dist[w] > 0) then
				fails += 1
				print("FAIL dojo word " .. w .. " in " .. where)
			end
		end
	else
		for k, v in o do
			if k ~= "_k" then
				scan(v, where .. "." .. k)
			end
		end
	end
end
scan(require("../src/shared/Data/Dojo"), "dojo")
local pool2 = chunks(require("../src/shared/Data/DailyPool"))
eq(pool2, pool, "daily pool matches the website")
for n = 1, 400 do
	local w = Daily.word(pool2, n, function(x)
		return RG.dist[x] ~= nil
	end)
	checks += 1
	if not RG.dist[w] then
		fails += 1
		print("FAIL daily " .. n)
	end
end

print(if fails == 0 then `ALL {checks} LUAU CHECKS PASSED` else `{fails} of {checks} checks failed`)
process.exit(if fails == 0 then 0 else 1)

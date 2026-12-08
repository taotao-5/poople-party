--!nonstrict
-- Multiplayer lobbies: settings, rounds, scoring and results.
-- Mirrors the lobby code in server.js; keep the two in step (tests/vectors.json replays the same games through both).
-- No Roblox APIs here: the clock, timers, randomness and message delivery come in through `env`.
local Rules = require("./Rules")

local Lobby = {}
Lobby.COUNTDOWN_MS = 3000
Lobby.ROUND_END_MS = 10000
Lobby.GRACE_MS = 60000
Lobby.GIVE_UP_PENALTY = 5
Lobby.MODES = { "fastest", "ranked", "shortest", "golf", "fts" }
Lobby.DEFAULT_SETTINGS = { playerLimit = 4, mode = "fastest", timeLimit = 60, bonusTime = 30, target = 5, rounds = 5, undo = true, public = false, name = "" }

local TARGET = Rules.TARGET

local function clamp(v, lo, hi, def)
	v = tonumber(v)
	if v == nil or v ~= v or math.abs(v) == math.huge then
		return def
	end
	return math.min(hi, math.max(lo, math.floor(v + 0.5)))
end

local function newStats()
	return { played = 0, solved = 0, perfect = 0, firsts = 0, words = 0, over = 0, pover = 0, time = 0, best = nil }
end

-- env: { graph, now() ms, setTimeout(ms, fn) -> handle, clearTimeout(handle), send(key, msg), random(n) -> 1..n,
--        isGold(key)?, isOwner(key)?, record(lobby, players, noWin)?, closed(lobby)? }
function Lobby.newHost(env)
	local H = { lobbies = {}, byKey = {}, env = env }
	local G = env.graph
	local nextId = 1

	local function send(p, msg)
		if not p.offline then
			env.send(p.key, msg)
		end
	end
	local function active(l)
		local r = {}
		for _, p in l.players do
			if not p.waiting then
				table.insert(r, p)
			end
		end
		return r
	end
	local function isGolf(l)
		return l.settings.mode == "golf"
	end
	local function len(p)
		return #p.path - 1
	end

	local function view(l, me)
		local reveal = l.state == "roundEnd"
		local spectating = l.state == "playing" and (me.waiting or me.status == "finished" or me.status == "gaveup")
		local hideCounts = l.settings.mode == "shortest" and not reveal and not spectating
		local players = {}
		for _, p in l.players do
			local showCount = not (hideCounts and p.id ~= me.id)
			table.insert(players, {
				id = p.id, name = p.name, userId = p.userId, gold = env.isGold and env.isGold(p.key) or nil,
				ready = p.ready, offline = p.offline, score = p.score, waiting = p.waiting, status = p.status,
				count = if showCount then math.max(0, #p.path - 1) else nil,
				path = if reveal or spectating or p.id == me.id then p.path else nil,
				roundPoints = if reveal then p.roundPoints else nil,
				stats = if l.state == "gameEnd" then p.stats else nil,
			})
		end
		return {
			t = "state", now = env.now(), you = me.id, code = l.code, state = l.state, hostId = l.hostId, settings = l.settings,
			seq = me.seq, round = l.round, startWord = if l.state == "playing" or reveal then l.startWord else nil,
			endsAt = l.endsAt, first = l.first, gameOver = l.gameOver, walkover = l.walkover, winners = l.winners,
			shortest = if reveal then l.shortest else nil, players = players,
		}
	end
	H.view = view

	local function note(l, text)
		for _, p in l.players do
			send(p, { t = "note", text = text })
		end
	end
	-- Until the host types a "first to" number, Fastest ranked uses 5 points per player in the lobby.
	local function autoTarget(l)
		if l.autoTarget and l.state == "lobby" then
			l.settings.target = if l.settings.mode == "ranked" then math.min(200, 5 * #l.players) else Lobby.DEFAULT_SETTINGS.target
		end
	end
	local function broadcast(l)
		autoTarget(l)
		for _, p in l.players do
			send(p, view(l, p))
		end
		if env.changed then
			env.changed(l)
		end
	end
	H.broadcast = broadcast
	local function setTimer(l, ms, fn)
		if l.timer then
			env.clearTimeout(l.timer)
		end
		l.endsAt = if ms == nil then nil else env.now() + ms
		l.timer = if ms == nil then nil else env.setTimeout(ms, fn)
	end

	local startRound, endRound, endGame

	local function recordGame(l, noWin)
		local ps = active(l)
		if #ps < 2 and not noWin then
			return
		end
		if env.record then
			env.record(l, ps, noWin)
		end
	end

	function endRound(l)
		if l.state ~= "playing" then
			return
		end
		setTimer(l, nil)
		local ps = active(l)
		local finished = {}
		for _, p in ps do
			if p.status == "playing" then
				p.status = "gaveup"
			end
			if p.status == "finished" then
				table.insert(finished, p)
			end
			p.roundPoints = 0
		end
		local optimal = G.dist[l.startWord]
		local m = l.settings.mode
		table.sort(finished, function(a, b)
			return a.finishedAt < b.finishedAt
		end)
		if m == "fastest" then
			if finished[1] then
				finished[1].roundPoints = 1
			end
		elseif m == "ranked" then
			for i, p in finished do
				p.roundPoints = #ps - (i - 1)
			end
		elseif m == "shortest" then
			local best = math.huge
			for _, p in finished do
				best = math.min(best, len(p))
			end
			for _, p in finished do
				if len(p) == best then
					p.roundPoints = 1
				end
			end
		elseif m == "golf" then
			for _, p in ps do
				p.roundPoints = if p.status == "finished" then len(p) else Lobby.GIVE_UP_PENALTY + optimal
			end
		elseif #finished > 0 then
			local first = finished[1]
			local others, beat = 0, {}
			for _, p in finished do
				if p ~= first then
					others += 1
					if len(p) < len(first) then
						table.insert(beat, p)
					end
				end
			end
			if others == 0 then
				first.roundPoints = 2
			elseif #beat > 0 then
				for _, p in beat do
					p.roundPoints = 1
				end
			else
				first.roundPoints = 1
			end
		end
		for _, p in ps do
			p.score += p.roundPoints
		end
		for _, p in ps do
			local st = p.stats
			st.played += 1
			if p.status ~= "finished" then
				st.over += 6
			else
				st.solved += 1
				st.words += len(p)
				st.over += len(p) - optimal
				st.pover += len(p) - optimal
				st.time += p.finishMs
				if len(p) == optimal then
					st.perfect += 1
				end
				if p.finishedAt == 1 then
					st.firsts += 1
				end
				if st.best == nil or p.finishMs < st.best then
					st.best = p.finishMs
				end
			end
		end
		l.shortest = Rules.pathFrom(G, l.startWord)
		l.state = "roundEnd"
		l.gameOver = false
		l.winners = {}
		if #ps > 0 then
			local b
			if m == "golf" then
				if l.round >= l.settings.rounds then
					b = math.huge
					for _, p in ps do
						b = math.min(b, p.score)
					end
				end
			else
				b = -math.huge
				for _, p in ps do
					b = math.max(b, p.score)
				end
				if b < l.settings.target then
					b = nil
				end
			end
			if b ~= nil then
				l.gameOver = true
				for _, p in ps do
					if p.score == b then
						table.insert(l.winners, p.id)
					end
				end
			end
		end
		if l.gameOver then
			recordGame(l)
		end
		setTimer(l, Lobby.ROUND_END_MS, function()
			if l.gameOver then
				endGame(l)
			else
				startRound(l)
			end
		end)
		broadcast(l)
	end

	function startRound(l)
		l.round += 1
		l.state = "countdown"
		l.first = nil
		l.shortest = nil
		l.finishSeq = 0
		l.startWord = G.starts[env.random(#G.starts)]
		for _, p in l.players do
			if p.waiting then
				p.waiting = false
				if isGolf(l) then
					local s = 0
					for _, q in l.players do
						if q ~= p and not q.waiting then
							s = math.max(s, q.score)
						end
					end
					p.score = s
				end
			end
			p.status = "playing"
			p.path = { l.startWord }
			p.finishedAt = 0
			p.roundPoints = nil
		end
		setTimer(l, Lobby.COUNTDOWN_MS, function()
			l.state = "playing"
			l.roundStart = env.now()
			local m = l.settings.mode
			if m == "shortest" or m == "golf" then
				setTimer(l, l.settings.timeLimit * 1000, function()
					endRound(l)
				end)
			else
				setTimer(l, nil)
			end
			broadcast(l)
		end)
		broadcast(l)
	end

	local function checkRoundEnd(l)
		if l.state ~= "playing" then
			return
		end
		local ps = active(l)
		local anyPlaying, anyFinished = false, false
		for _, p in ps do
			anyPlaying = anyPlaying or p.status == "playing"
			anyFinished = anyFinished or p.status == "finished"
		end
		if not anyPlaying then
			return endRound(l)
		end
		if l.settings.mode == "fastest" and anyFinished then
			return endRound(l)
		end
		broadcast(l)
	end

	function endGame(l)
		setTimer(l, nil)
		l.state = "gameEnd"
		broadcast(l)
	end

	local function toLobby(l)
		setTimer(l, nil)
		l.state = "lobby"
		l.round = 0
		l.gameOver = false
		l.walkover = false
		l.winners = {}
		l.first = nil
		l.shortest = nil
		l.startWord = nil
		for _, p in l.players do
			p.score = 0
			p.ready = false
			p.waiting = false
			p.status = "idle"
			p.path = {}
			p.roundPoints = nil
			p.stats = newStats()
		end
		broadcast(l)
	end

	-- Everyone else has left mid-game: the last player wins and the game ends.
	local function walkover(l)
		setTimer(l, nil)
		local p = l.players[1]
		if p.waiting then
			p.waiting = false
			p.status = "idle"
			p.path = if l.startWord then { l.startWord } else {}
		end
		if p.roundPoints == nil then
			p.roundPoints = 0
		end
		if not l.startWord then
			l.startWord = G.starts[1]
		end
		l.shortest = l.shortest or Rules.pathFrom(G, l.startWord)
		if #p.path == 0 then
			p.path = { l.startWord }
		end
		l.state = "gameEnd"
		l.gameOver = true
		l.walkover = true
		l.winners = { p.id }
		recordGame(l, true)
		broadcast(l)
	end

	local function removePlayer(l, p, why)
		local i = table.find(l.players, p)
		if not i then
			return
		end
		if p.dropTimer then
			env.clearTimeout(p.dropTimer)
			p.dropTimer = nil
		end
		table.remove(l.players, i)
		H.byKey[p.key] = nil
		if #l.players == 0 then
			if l.timer then
				env.clearTimeout(l.timer)
			end
			H.lobbies[l.code] = nil
			if env.closed then
				env.closed(l)
			end
			return
		end
		if l.hostId == p.id then
			local nh = l.players[1]
			for _, q in l.players do
				if not q.offline then
					nh = q
					break
				end
			end
			l.hostId = nh.id
		end
		note(l, `{p.name} {why or "left"}`)
		if l.state ~= "lobby" and not l.gameOver and #l.players == 1 then
			return walkover(l)
		end
		if l.first and l.first.id == p.id and l.state == "playing" then
			return endRound(l)
		end
		if l.state == "playing" then
			checkRoundEnd(l)
		else
			broadcast(l)
		end
	end

	local function makeCode()
		local A = "ABCDEFGHJKLMNPQRSTUVWXYZ"
		while true do
			local c = ""
			for _ = 1, 4 do
				local i = env.random(#A)
				c ..= string.sub(A, i, i)
			end
			if not H.lobbies[c] then
				return c
			end
		end
	end
	local function newPlayer(key, info)
		local p = {
			key = key, id = "p" .. nextId, userId = info.userId, name = info.name, offline = false, seq = 0, ready = false, score = 0,
			waiting = false, status = "idle", path = {}, finishedAt = 0, roundPoints = nil, stats = newStats(),
		}
		nextId += 1
		return p
	end
	local function err(key, msg)
		env.send(key, { t = "error", msg = msg })
	end

	-- Returns the lobby a player is in (and their seat), or nil.
	function H.where(key)
		local e = H.byKey[key]
		if e then
			return e.lobby, e.player
		end
		return nil
	end

	function H.create(key, info)
		if H.byKey[key] then
			return
		end
		local l = {
			autoTarget = true, banned = {}, code = makeCode(), players = {}, settings = table.clone(Lobby.DEFAULT_SETTINGS), state = "lobby", round = 0,
			timer = nil, endsAt = nil, first = nil, gameOver = false, walkover = false, winners = {}, shortest = nil, startWord = nil,
		}
		local p = newPlayer(key, info)
		table.insert(l.players, p)
		l.hostId = p.id
		H.lobbies[l.code] = l
		H.byKey[key] = { lobby = l, player = p }
		broadcast(l)
		return l
	end

	function H.join(key, info, code)
		if H.byKey[key] then
			return
		end
		local l = H.lobbies[string.upper((string.gsub(tostring(code or ""), "%s", "")))]
		if not l then
			return err(key, "Lobby not found")
		end
		if l.banned[key] then
			return err(key, "The host removed you from this lobby")
		end
		if #l.players >= l.settings.playerLimit then
			return err(key, "Lobby is full")
		end
		local p = newPlayer(key, info)
		if l.state ~= "lobby" then
			p.waiting = true
			p.status = "waiting"
		end
		table.insert(l.players, p)
		H.byKey[key] = { lobby = l, player = p }
		note(l, `{p.name} joined`)
		broadcast(l)
		return l
	end

	-- The player's connection dropped: hold the seat so they can come back.
	function H.drop(key)
		local l, p = H.where(key)
		if not l or p.offline then
			return
		end
		p.offline = true
		p.dropTimer = env.setTimeout(Lobby.GRACE_MS, function()
			p.dropTimer = nil
			removePlayer(l, p)
		end)
		broadcast(l)
	end

	function H.resume(key)
		local l, p = H.where(key)
		if not l then
			return false
		end
		if p.dropTimer then
			env.clearTimeout(p.dropTimer)
			p.dropTimer = nil
		end
		p.offline = false
		broadcast(l)
		return true
	end

	local handlers = {}
	function handlers.sync(l, p)
		send(p, view(l, p))
	end
	function handlers.leave(l, p)
		removePlayer(l, p)
		env.send(p.key, { t = "left" })
	end
	function handlers.ready(l, p)
		if l.state ~= "lobby" then
			return
		end
		p.ready = not p.ready
		broadcast(l)
	end
	function handlers.settings(l, p, m)
		if l.hostId ~= p.id or l.state ~= "lobby" then
			return
		end
		local s, cur = if type(m.settings) == "table" then m.settings else {}, l.settings
		local mode = if table.find(Lobby.MODES, s.mode) then s.mode else cur.mode
		local t = tonumber(s.target)
		if t ~= nil and t == t and math.abs(t) ~= math.huge and t ~= cur.target then
			l.autoTarget = false
		end
		local name = cur.name
		if type(s.name) == "string" then
			name = string.sub(string.gsub(string.gsub(s.name, "%s+", " "), "^ *(.-) *$", "%1"), 1, 24)
		end
		l.settings = {
			playerLimit = math.max(#l.players, clamp(s.playerLimit, 1, 8, cur.playerLimit)),
			mode = mode,
			timeLimit = clamp(s.timeLimit, 5, 60, cur.timeLimit),
			bonusTime = clamp(s.bonusTime, 5, 60, cur.bonusTime),
			target = if mode == "ranked" then clamp(s.target, 0, 200, cur.target) else clamp(s.target, 1, 100, math.min(100, math.max(1, cur.target))),
			rounds = clamp(s.rounds, 1, 100, cur.rounds),
			undo = not not s.undo,
			public = if s.public == nil then cur.public else not not s.public,
			name = name,
		}
		broadcast(l)
	end
	function handlers.kick(l, p, m)
		if l.hostId ~= p.id then
			return
		end
		local q
		for _, x in l.players do
			if x.id == m.id then
				q = x
			end
		end
		if not q or q == p then
			return
		end
		l.banned[q.key] = true
		env.send(q.key, { t = "error", msg = "The host removed you from the lobby" })
		removePlayer(l, q, "was removed by the host")
		env.send(q.key, { t = "left" })
	end
	function handlers.start(l, p)
		if l.hostId == p.id and l.state == "lobby" then
			startRound(l)
		end
	end
	handlers.next = function(l, p)
		if l.hostId ~= p.id then
			return
		end
		if l.state == "gameEnd" then
			toLobby(l)
		elseif l.state == "roundEnd" then
			if l.gameOver then
				endGame(l)
			else
				startRound(l)
			end
		end
	end
	function handlers.word(l, p, m)
		if type(m.n) == "number" then
			p.seq = m.n
		end
		if l.state ~= "playing" or p.status ~= "playing" then
			return
		end
		local w = string.upper(tostring(m.word or ""))
		local last = p.path[#p.path]
		local bad = if string.match(w, "^[A-Z][A-Z][A-Z][A-Z]$") then Rules.problem(G, last, w) else "Enter a 4-letter word"
		if bad then
			return send(p, { t = "reject", msg = bad })
		end
		table.insert(p.path, w)
		if w == TARGET then
			p.status = "finished"
			l.finishSeq += 1
			p.finishedAt = l.finishSeq
			p.finishMs = env.now() - l.roundStart
			if l.settings.mode == "fts" and not l.first then
				l.first = { id = p.id, name = p.name, len = #p.path - 1 }
				setTimer(l, l.settings.bonusTime * 1000, function()
					endRound(l)
				end)
			end
		end
		checkRoundEnd(l)
	end
	function handlers.undo(l, p, m)
		if type(m.n) == "number" then
			p.seq = m.n
		end
		if l.state ~= "playing" or p.status ~= "playing" or not l.settings.undo or #p.path < 2 then
			return
		end
		table.remove(p.path)
		broadcast(l)
	end
	-- Owner-only hint: answered only for the game's owner.
	function handlers.hint(l, p)
		if not (env.isOwner and env.isOwner(p.key)) then
			return
		end
		if l.state ~= "playing" or p.status ~= "playing" then
			return send(p, { t = "hint", ok = true })
		end
		local last = p.path[#p.path]
		if G.dist[last] then
			send(p, { t = "hint", ok = true, from = last, path = Rules.pathFrom(G, last) })
		end
	end
	function handlers.giveup(l, p)
		if l.state ~= "playing" or p.status ~= "playing" then
			return
		end
		p.status = "gaveup"
		checkRoundEnd(l)
	end

	function H.handle(key, m)
		local l, p = H.where(key)
		if not l or type(m) ~= "table" then
			return
		end
		local h = handlers[m.t]
		if h then
			h(l, p, m)
		end
	end

	-- Public lobbies shown on the Play screen.
	function H.publicLobbies()
		local out = {}
		for _, l in H.lobbies do
			local s = l.settings
			if s.public then
				local host = l.players[1]
				for _, p in l.players do
					if p.id == l.hostId then
						host = p
					end
				end
				table.insert(out, {
					code = l.code, name = if s.name ~= "" then s.name else `{host.name}'s lobby`, host = host.name, players = #l.players, limit = s.playerLimit,
					mode = s.mode, inGame = l.state ~= "lobby", round = l.round, rounds = s.rounds, target = s.target,
				})
			end
		end
		table.sort(out, function(a, b)
			local fa, fb = a.players >= a.limit, b.players >= b.limit
			if fa ~= fb then
				return fb
			end
			if a.players ~= b.players then
				return a.players > b.players
			end
			return a.code < b.code
		end)
		return out
	end

	return H
end

return Lobby

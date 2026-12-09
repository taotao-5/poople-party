--!nonstrict
-- Poople Party server: lobbies, saved progress, leaderboards and the per-lobby chat channels.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local DataStoreService = game:GetService("DataStoreService")
local TextService = game:GetService("TextService")
local TextChatService = game:GetService("TextChatService")
local UserService = game:GetService("UserService")
local HttpService = game:GetService("HttpService")

local Shared = ReplicatedStorage:WaitForChild("Poople")
local Rules = require(Shared.Rules)
local Score = require(Shared.Score)
local Lobby = require(Shared.Lobby)
local Game = require(Shared.Game)
local G = Game.graph

local Net = Instance.new("RemoteEvent")
Net.Name = "Net"
Net.Parent = Shared
local Call = Instance.new("RemoteFunction")
Call.Name = "Call"
Call.Parent = Shared

local SAVE_EVERY = 120
local LB_CACHE = 120
local NAME_CHANGE_SECS = 60

-- Saved progress ------------------------------------------------------------------------------------------------

local store, boards
do
	local ok = pcall(function()
		store = DataStoreService:GetDataStore("player_v1")
		boards = {
			dojo = DataStoreService:GetOrderedDataStore("lb_dojo_v1"),
			unlimited = DataStoreService:GetOrderedDataStore("lb_unlimited_v1"),
			party = DataStoreService:GetOrderedDataStore("lb_party_v1"),
		}
	end)
	if not ok then
		store, boards = nil, nil -- Studio without API access: play works, nothing is saved
	end
end

local function blank()
	return { dojo = { st = {}, run = {}, rnd = {}, hideLong = false }, daily = {}, stats = {} }
end
-- session[userId] = { data, loaded (safe to save), dirty, posted = last leaderboard values }
local session = {}

local function scores(data)
	local unl = Score.unlimited(data.dojo.unl, #Game.sorted)
	return { dojo = Score.dojoXp(Game.xpTable, data.dojo.st), unlimited = unl.total, party = Score.party(data.stats), gold = unl.cycles > 0 }
end

local function load(player)
	local s = { data = blank(), loaded = false, dirty = false, posted = {} }
	session[player.UserId] = s
	if not store then
		return s
	end
	for attempt = 1, 3 do
		local ok, v = pcall(store.GetAsync, store, "u_" .. player.UserId)
		if ok then
			if type(v) == "table" then
				local b = blank()
				s.data = { dojo = if type(v.dojo) == "table" then v.dojo else b.dojo, daily = if type(v.daily) == "table" then v.daily else b.daily, stats = if type(v.stats) == "table" then v.stats else b.stats }
				for _, k in { "st", "run", "rnd" } do
					if type(s.data.dojo[k]) ~= "table" then
						s.data.dojo[k] = {}
					end
				end
			end
			s.loaded = true
			break
		end
		task.wait(attempt)
	end
	return s
end

local function save(userId)
	local s = session[userId]
	if not s or not s.loaded or not s.dirty or not store then
		return
	end
	s.dirty = false
	local ok = pcall(store.SetAsync, store, "u_" .. userId, s.data, { userId })
	if not ok then
		s.dirty = true
		return
	end
	local sc = scores(s.data)
	for name, ods in boards do
		local v = math.floor(sc[name] * (if name == "dojo" then 100 else 1) + 0.5)
		if v > 0 and s.posted[name] ~= v then
			if pcall(ods.SetAsync, ods, "u_" .. userId, v) then
				s.posted[name] = v
			end
		end
	end
end

task.spawn(function()
	while true do
		task.wait(SAVE_EVERY)
		for userId in session do
			task.spawn(save, userId)
		end
	end
end)
game:BindToClose(function()
	for userId in session do
		task.spawn(save, userId)
	end
	task.wait(3)
end)

-- Leaderboards: top 100 per board, refreshed every couple of minutes.
local lbCache, lbAt, lbBusy = nil, 0, false
local function leaderboards()
	if lbCache and os.clock() - lbAt < LB_CACHE then
		return lbCache
	end
	if not boards then
		return { dojo = {}, unlimited = {}, party = {} }
	end
	while lbBusy do
		task.wait(0.2)
	end
	if lbCache and os.clock() - lbAt < LB_CACHE then
		return lbCache
	end
	lbBusy = true
	local out, ids, gold = {}, {}, {}
	for name, ods in boards do
		out[name] = {}
		local ok, page = pcall(function()
			return ods:GetSortedAsync(false, 100):GetCurrentPage()
		end)
		if ok then
			for _, e in page do
				local id = tonumber(string.match(e.key, "^u_(%d+)$"))
				if id and e.value > 0 then
					table.insert(out[name], { userId = id, v = if name == "dojo" then e.value / 100 else e.value })
					ids[id] = true
					if name == "unlimited" and e.value >= #Game.sorted then
						gold[id] = true
					end
				end
			end
		end
	end
	local list, names = {}, {}
	for id in ids do
		table.insert(list, id)
	end
	for i = 1, #list, 100 do
		local ok, infos = pcall(UserService.GetUserInfosByUserIdsAsync, UserService, { table.unpack(list, i, math.min(i + 99, #list)) })
		if ok then
			for _, info in infos do
				names[info.Id] = info.DisplayName
			end
		end
	end
	for id, s in session do
		if scores(s.data).gold then
			gold[id] = true
		end
	end
	for _, rows in out do
		for _, r in rows do
			r.name = names[r.userId] or "Player"
			r.gold = gold[r.userId] or nil
		end
	end
	lbCache, lbAt, lbBusy = out, os.clock(), false
	return out
end

-- Lobbies -------------------------------------------------------------------------------------------------------

local function playerOf(userId)
	return Players:GetPlayerByUserId(userId)
end
local owner = function(userId)
	return game.CreatorType == Enum.CreatorType.User and userId == game.CreatorId
end

local channels = {}
local function syncChat(l)
	local ch = channels[l.code]
	if not ch then
		ch = Instance.new("TextChannel")
		ch.Name = "Poople_" .. l.code
		ch.Parent = TextChatService
		channels[l.code] = ch
	end
	local inLobby = {}
	for _, p in l.players do
		inLobby[p.userId] = true
		local pl = playerOf(p.userId)
		if pl and not ch:FindFirstChild(pl.Name) then
			task.spawn(pcall, ch.AddUserAsync, ch, p.userId)
		end
	end
	for _, src in ch:GetChildren() do
		if src:IsA("TextSource") and not inLobby[src.UserId] then
			src:Destroy()
		end
	end
end

local H
H = Lobby.newHost({
	graph = G,
	now = function()
		return math.floor(workspace:GetServerTimeNow() * 1000)
	end,
	setTimeout = function(ms, fn)
		local t = { live = true }
		task.delay(ms / 1000, function()
			if t.live then
				t.live = false
				fn()
			end
		end)
		return t
	end,
	clearTimeout = function(t)
		t.live = false
	end,
	send = function(userId, msg)
		local pl = playerOf(userId)
		if pl then
			Net:FireClient(pl, msg)
		end
	end,
	random = function(n)
		return math.random(n)
	end,
	isGold = function(userId)
		local s = session[userId]
		return s ~= nil and scores(s.data).gold
	end,
	isOwner = owner,
	changed = syncChat,
	closed = function(l)
		if channels[l.code] then
			channels[l.code]:Destroy()
			channels[l.code] = nil
		end
	end,
	-- Saves a finished game to each player's stats. Solo games don't count.
	record = function(l, ps, noWin)
		for _, p in ps do
			local s = session[p.userId]
			if s then
				local st, a = s.data.stats, p.stats
				local function add(k, v)
					st[k] = (st[k] or 0) + v
				end
				add("games", 1)
				add("wins", if not noWin and table.find(l.winners, p.id) then 1 else 0)
				add("rounds", a.played)
				add("solved", a.solved)
				add("perfect", a.perfect)
				add("firsts", a.firsts)
				add("words", a.words)
				add("pover", a.pover)
				add("ms", a.time)
				s.dirty = true
				local pl = playerOf(p.userId)
				if pl then
					Net:FireClient(pl, { t = "stats", stats = st })
				end
			end
		end
	end,
})

local function info(player)
	return { name = player.DisplayName, userId = player.UserId }
end

-- Lobby names are typed by players, so they go through Roblox's text filter and can change once a minute.
local lastName = {}
local function filterName(player, name)
	name = string.sub(string.gsub(string.gsub(name, "%s+", " "), "^ *(.-) *$", "%1"), 1, 24)
	if name == "" then
		return ""
	end
	local ok, res = pcall(function()
		return TextService:FilterStringAsync(name, player.UserId, Enum.TextFilterContext.PublicChat):GetNonChatStringForBroadcastAsync()
	end)
	return if ok and type(res) == "string" then res else ""
end

-- Client messages -----------------------------------------------------------------------------------------------

local SETKEYS = { custom = true }
for k in Game.sets do
	SETKEYS[k] = true
end
local GRADES = { g = true, y = true, r = true }
local PUT = { rnd = "table", custom = "table", hideLong = "boolean", daily = "table" }

local function clean(v, limit)
	local ok, json = pcall(HttpService.JSONEncode, HttpService, v)
	if not ok or #json > limit then
		return nil, false
	end
	return HttpService:JSONDecode(json), true
end

local data = {}
function data.grade(s, m)
	if not SETKEYS[m.sk] or type(m.word) ~= "string" or not G.dist[m.word] or (m.g ~= nil and not GRADES[m.g]) then
		return
	end
	local st = s.data.dojo.st
	st[m.sk] = st[m.sk] or {}
	st[m.sk][m.word] = m.g
end
function data.clear(s, m)
	if not SETKEYS[m.sk] or type(m.words) ~= "string" or #m.words > 4 * #Game.words then
		return
	end
	local st = s.data.dojo.st[m.sk]
	if st then
		for i = 1, #m.words, 4 do
			st[string.sub(m.words, i, i + 3)] = nil
		end
	end
	if type(m.run) == "string" and #m.run <= 80 then
		s.data.dojo.run[m.run] = nil
	end
end
function data.put(s, m)
	if type(m.key) ~= "string" then
		return
	end
	if m.key == "run" then
		if type(m.id) ~= "string" or #m.id > 80 then
			return
		end
		local v, ok = nil, true
		if m.value ~= nil then
			v, ok = clean(m.value, 60000)
		end
		if ok then
			s.data.dojo.run[m.id] = v
		end
	elseif PUT[m.key] and type(m.value) == PUT[m.key] then
		local v, ok = clean(m.value, 20000)
		if ok then
			if m.key == "daily" then
				s.data.daily = v
			else
				s.data.dojo[m.key] = v
			end
		end
	end
end
-- Unlimited: the server checks the line itself before counting the word.
function data.unl(s, m)
	local path = m.path
	if type(path) ~= "table" or #path < 2 or #path > 200 or not Game.sortedIndex[path[1]] or path[#path] ~= Rules.TARGET then
		return
	end
	for i = 2, #path do
		if type(path[i]) ~= "string" or Rules.problem(G, path[i - 1], path[i]) then
			return
		end
	end
	local u, i = Score.unlimited(s.data.dojo.unl, #Game.sorted), Game.sortedIndex[path[1]]
	local done, cycles = string.sub(u.done, 1, i - 1) .. "1" .. string.sub(u.done, i + 1), u.cycles
	if not string.find(done, "0", 1, true) then
		done = string.rep("0", #done)
		cycles += 1
	end
	s.data.dojo.unl = { done = done, cycles = cycles }
end

local budget = {}
local function allowed(player)
	local b = budget[player] or { n = 0, at = os.clock() }
	budget[player] = b
	local now = os.clock()
	b.n = math.max(0, b.n - (now - b.at) * 20)
	b.at = now
	b.n += 1
	return b.n <= 60
end

local function hello(player)
	local s = session[player.UserId] or load(player)
	local launch = nil
	local ok, join = pcall(player.GetJoinData, player)
	if ok and type(join) == "table" and type(join.LaunchData) == "string" then
		launch = string.match(string.upper(join.LaunchData), "^%u%u%u%u$")
	end
	Net:FireClient(player, { t = "hello", data = s.data, saved = s.loaded and store ~= nil, owner = owner(player.UserId), launch = launch })
	if H.where(player.UserId) then
		H.resume(player.UserId)
	end
end

Net.OnServerEvent:Connect(function(player, m)
	if type(m) ~= "table" or type(m.t) ~= "string" or not allowed(player) then
		return
	end
	local key = player.UserId
	if m.t == "hello" then
		hello(player)
	elseif m.t == "create" then
		H.create(key, info(player))
	elseif m.t == "join" then
		H.join(key, info(player), m.code)
	elseif data[m.t] then
		local s = session[key]
		if s then
			data[m.t](s, m)
			s.dirty = true
		end
	elseif m.t == "settings" and type(m.settings) == "table" then
		local l, p = H.where(key)
		if not l or l.hostId ~= p.id then
			return
		end
		local name = m.settings.name
		if type(name) == "string" and name ~= l.settings.name then
			if os.clock() - (lastName[key] or -1e9) < NAME_CHANGE_SECS then
				Net:FireClient(player, { t = "error", msg = "The lobby name can change once a minute" })
				m.settings.name = l.settings.name
			else
				lastName[key] = os.clock()
				m.settings.name = filterName(player, name)
			end
		else
			m.settings.name = nil
		end
		H.handle(key, m)
	else
		H.handle(key, m)
	end
end)

-- Owner-only: runs Roblox's text filter over the whole word list and returns the words it changes.
local function audit(player)
	local flagged = {}
	local function filtered(text)
		local ok, res = pcall(function()
			return TextService:FilterStringAsync(text, player.UserId, Enum.TextFilterContext.PublicChat):GetNonChatStringForBroadcastAsync()
		end)
		return if ok then res else nil
	end
	-- Ten words per call keeps this under Roblox's filter rate limit; any batch that comes back changed is rechecked word by word.
	for i = 1, #Game.words, 10 do
		local batch = table.concat(Game.words, " ", i, math.min(i + 9, #Game.words))
		local res = filtered(batch)
		if res ~= batch then
			for k = i, math.min(i + 9, #Game.words) do
				local w = Game.words[k]
				local one = filtered(w)
				if one == nil then
					task.wait(2)
					one = filtered(w)
				end
				if one ~= w then
					table.insert(flagged, if one == nil then w .. "?" else w)
				end
				task.wait(0.1)
			end
		end
		task.wait(0.1)
	end
	return flagged
end

Call.OnServerInvoke = function(player, what)
	if what == "leaderboards" then
		return leaderboards()
	elseif what == "lobbies" then
		return H.publicLobbies()
	elseif what == "audit" and owner(player.UserId) then
		return audit(player)
	end
	return nil
end

Players.PlayerAdded:Connect(load)
for _, p in Players:GetPlayers() do
	task.spawn(load, p)
end
Players.PlayerRemoving:Connect(function(player)
	H.drop(player.UserId)
	budget[player] = nil
	lastName[player.UserId] = nil
	save(player.UserId)
	session[player.UserId] = nil
end)

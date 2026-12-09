--!nonstrict
-- Poople Party client: every screen of the game. Mirrors public/client.js; lobby rules live on the server.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local StarterGui = game:GetService("StarterGui")
local GuiService = game:GetService("GuiService")
local SocialService = game:GetService("SocialService")

local Shared = ReplicatedStorage:WaitForChild("Poople")
local Rules = require(Shared.Rules)
local Score = require(Shared.Score)
local Game = require(Shared.Game)
local UI = require(script.UI)
local Net = Shared:WaitForChild("Net")
local Call = Shared:WaitForChild("Call")
local C, G, TARGET = UI.C, Game.graph, Rules.TARGET
local me = Players.LocalPlayer

local MODES = {
	fastest = { "Fastest wins", "First player to reach POOP wins the round and scores 1 point." },
	ranked = { "Fastest ranked", "Everyone races to POOP. With n players, 1st to finish scores n, 2nd scores n-1, and so on." },
	shortest = { "Shortest wins", "Fewest words to reach POOP within the time limit scores 1 point. Ties all score." },
	golf = { "Golf", "Your word count is added to your score each round. Lowest total wins." },
	fts = { "Fastest → Shortest", "First to POOP wins unless someone finishes with a shorter path in the bonus time." },
}
local MODE_ORDER = { "fastest", "ranked", "shortest", "golf", "fts" }
local W = 760

-- Screen ------------------------------------------------------------------------------------------------------
pcall(function()
	StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.All, false)
	StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Chat, true)
end)
-- Chat sits bottom-left, out of the way of the page.
pcall(function()
	local w = game:GetService("TextChatService"):WaitForChild("ChatWindowConfiguration", 5)
	w.VerticalAlignment = Enum.VerticalAlignment.Bottom
end)
-- Chat starts closed so it never covers the menu; the chat button in the top bar opens it.
task.spawn(function()
	-- Roblox opens chat by itself shortly after joining, so one call is not enough.
	for _ = 1, 20 do
		pcall(StarterGui.SetCore, StarterGui, "ChatActive", false)
		task.wait(0.5)
	end
end)
local gui = UI.new("ScreenGui", { Name = "Poople", ResetOnSpawn = false, IgnoreGuiInset = true, ZIndexBehavior = Enum.ZIndexBehavior.Sibling, Parent = me:WaitForChild("PlayerGui") })
local scale = UI.new("UIScale", {})
local root = UI.new("Frame", { BackgroundColor3 = C.bg, BorderSizePixel = 0, Parent = gui }, { scale })
local page = UI.new("ScrollingFrame", {
	BackgroundTransparency = 1, BorderSizePixel = 0, Size = UDim2.fromScale(1, 1), CanvasSize = UDim2.new(), AutomaticCanvasSize = Enum.AutomaticSize.Y,
	ScrollBarThickness = 6, ScrollingDirection = Enum.ScrollingDirection.Y, Parent = root,
}, { UI.list("v", 14), UI.new("UIPadding", { PaddingTop = UDim.new(0, 12), PaddingBottom = UDim.new(0, 40) }) })
local overlay = UI.new("Frame", { BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = 0.55, BorderSizePixel = 0, Size = UDim2.fromScale(1, 1), Visible = false, Active = true, Parent = root })
local toast = UI.new("TextLabel", { BackgroundColor3 = C.text, TextColor3 = C.white, TextSize = 15, FontFace = UI.font(Enum.FontWeight.SemiBold), AutomaticSize = Enum.AutomaticSize.XY,
	AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 52), Visible = false, ZIndex = 20, Parent = root }, { UI.corner(8), UI.pad(14, 8) })
local function fit()
	local vp = workspace.CurrentCamera.ViewportSize
	local s = math.clamp(math.min(vp.X / (W + 60), vp.Y / 520), 0.5, 1.25)
	scale.Scale = s
	root.Size = UDim2.fromScale(1 / s, 1 / s)
	-- The page starts below Roblox's own top-bar buttons, whatever the window size.
	local top = math.max(GuiService.TopbarInset.Height, 36) / s
	page.Position = UDim2.fromOffset(0, top)
	page.Size = UDim2.new(1, 0, 1, -top)
end
workspace.CurrentCamera:GetPropertyChangedSignal("ViewportSize"):Connect(fit)
GuiService:GetPropertyChangedSignal("TopbarInset"):Connect(fit)
fit()

-- State -------------------------------------------------------------------------------------------------------
local A = { route = "home", typed = "", msg = "", code = "", hintOn = false, data = nil, S = nil }
local S = nil
local owner, saved = false, true
local settingsOpen, spec, confirmLeave, hint = false, false, false, nil
local pubs, lb, lbTab = nil, nil, "dojo"
local timerLabel, timerMin = nil, 0
local Practice, Graph

local function now()
	return workspace:GetServerTimeNow() * 1000
end
local function secsLeft()
	return if S and S.endsAt then math.max(0, math.ceil((S.endsAt - now()) / 1000)) else nil
end
local function self()
	for _, p in S.players do
		if p.id == S.you then
			return p
		end
	end
	return S.players[1]
end
local function isHost()
	return S.hostId == S.you
end
local function golf()
	return S.settings.mode == "golf"
end
local function plural(n, one)
	return `{n} {one}{if n == 1 then "" else "s"}`
end
function A.send(m)
	Net:FireServer(m)
end

local toastN = 0
local function showToast(text)
	toastN += 1
	local n = toastN
	toast.Text, toast.Visible = text, true
	task.delay(3, function()
		if n == toastN then
			toast.Visible = false
		end
	end)
end

-- Rendering ---------------------------------------------------------------------------------------------------
local render
local pending = false
local function fill(parent, kids)
	for i = 1, table.maxn(kids) do
		local k = kids[i]
		if k then
			k.LayoutOrder = i
			k.Parent = parent
		end
	end
end
local function modal(kids, width)
	local card = UI.new("ScrollingFrame", {
		BackgroundColor3 = C.white, BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.new(0, width or 460, 0.9, 0),
		AutomaticCanvasSize = Enum.AutomaticSize.Y, CanvasSize = UDim2.new(), ScrollBarThickness = 6, ScrollingDirection = Enum.ScrollingDirection.Y,
	}, { UI.corner(14), UI.list("v", 10), UI.pad(18) })
	local inner = UI.col(kids, 10)
	inner.Parent = card
	-- Shrinks to its content when that is shorter than the screen.
	local function size()
		card.Size = UDim2.new(0, width or 460, 0, math.min(inner.AbsoluteSize.Y / scale.Scale + 36, overlay.AbsoluteSize.Y / scale.Scale * 0.92))
	end
	inner:GetPropertyChangedSignal("AbsoluteSize"):Connect(size)
	task.defer(size)
	return card
end

function A.msgLabel()
	return UI.new("TextLabel", { BackgroundTransparency = 1, Text = A.msg, TextSize = 15, FontFace = UI.font(Enum.FontWeight.SemiBold), TextColor3 = C.danger, Size = UDim2.new(0, 400, 0, 20) })
end
local msgN = 0
function A.flash(text)
	msgN += 1
	local n = msgN
	A.msg = text
	render()
	task.delay(1.6, function()
		if n == msgN and A.msg == text then
			A.msg = ""
			render()
		end
	end)
end
local focusRow = nil
function A.board(path, input)
	local rows = {}
	for i, w in path do
		rows[i] = UI.tiles(w)
	end
	if input then
		focusRow = UI.tiles(A.typed, { input = true })
		table.insert(rows, focusRow)
	else
		focusRow = rows[#rows]
	end
	return UI.box("v", 6, rows)
end
-- Letter buttons for devices without a keyboard.
local key
function A.keyboard()
	if UserInputService.KeyboardEnabled and not UserInputService.TouchEnabled then
		return nil
	end
	local function line(keys)
		local r = {}
		for _, k in keys do
			local wide = #k > 1
			table.insert(r, UI.button(if k == "Enter" then "Enter" elseif k == "Backspace" then "⌫" else k, function()
				key(k)
			end, { width = if wide then 64 else 40, height = 44, bold = true }))
		end
		return UI.row(r, 4)
	end
	return UI.col({
		line(string.split("QWERTYUIOP", "")), line(string.split("ASDFGHJKL", "")),
		line({ "Enter", "Z", "X", "C", "V", "B", "N", "M", "Backspace" }),
	}, 4)
end

local function nameText(p, tags)
	local s = if p.gold then `<font color="#c8960c"><b>{p.name}</b></font>` else `<b>{p.name}</b>`
	if tags then
		if p.id == S.hostId then
			s ..= ' <font color="#4b4b4b">(host)</font>'
		end
		if p.id == S.you then
			s ..= ' <font color="#4b4b4b">(you)</font>'
		end
	end
	return s
end
local function leaveBtn(width)
	return UI.button(if confirmLeave then "Tap again to leave" else "Leave game", function()
		if confirmLeave then
			confirmLeave = false
			A.send({ t = "leave" })
		else
			confirmLeave = true
			render()
			task.delay(3, function()
				if confirmLeave then
					confirmLeave = false
					render()
				end
			end)
		end
	end, { danger = confirmLeave, width = width or 180, bold = true })
end
local function kickBtn(q)
	if not isHost() or q.id == S.you then
		return nil
	end
	return UI.button("Remove", function()
		A.send({ t = "kick", id = q.id })
	end, { height = 28, size = 13 })
end

-- Home and menus ----------------------------------------------------------------------------------------------
local function go(route)
	return function()
		A.route = route
		if route == "dojo" then
			Practice.openDojo()
		elseif route == "unl" then
			Practice.openUnlimited(false)
		elseif route == "daily" then
			Practice.openDaily()
		elseif route == "solve" then
			Practice.openSolver("home")
		elseif route == "lb" then
			lb = nil
			task.spawn(function()
				local ok, res = pcall(Call.InvokeServer, Call, "leaderboards")
				lb = if ok and type(res) == "table" then res else false
				if A.route == "lb" then
					render()
				end
			end)
		end
		render()
	end
end
local function head()
	return UI.tiles(TARGET), UI.title("Poople Party"), UI.sub("Change one letter at a time to reach POOP. Race your friends.")
end
local function home()
	local a, b, c = head()
	return {
		a, b, c,
		UI.wrap({
			UI.mbox("Poople Dojo", "Practice, Poople solver and the Poople graph", go("dojo")),
			UI.mbox("Play", "Create or join a lobby and race your friends", go("play")),
			UI.mbox("Daily Poople", "One word a day, the same for everyone", go("daily")),
			UI.mbox("Unlimited", "Every word once, no repeats", go("unl")),
			UI.mbox("Leaderboards", "Dojo XP, Unlimited and Party score", go("lb")),
		}, W),
		UI.row({ UI.button("How to play", go("how"), { height = 34, size = 14 }), UI.button("Poople solver", go("solve"), { height = 34, size = 14 }) }, 10),
		if saved then nil else UI.hint("Progress can't be saved right now, so this visit won't be remembered."),
		if owner then UI.button("Owner: check word list", go("audit"), { height = 30, size = 13 }) else nil,
	}
end
-- Owner-only: asks the server to run Roblox's text filter over every word and lists the ones it blocks.
local auditText = nil
local function auditView()
	if auditText == nil then
		auditText = false
		task.spawn(function()
			local ok, res = pcall(Call.InvokeServer, Call, "audit")
			auditText = if not ok or type(res) ~= "table" then "The check failed. Try again later." elseif #res == 0 then "NONE" else table.concat(res, " ")
			if A.route == "audit" then
				render()
			end
		end)
	end
	local box = nil
	if auditText then
		box = UI.input(auditText, "", 620, { size = 15, height = 120 })
		box.TextEditable, box.TextWrapped, box.MultiLine = false, true, true
	end
	return {
		UI.title("Word list check", true),
		UI.hint(if auditText then "Words Roblox's filter blocks (a ? means the check failed for that word). Select the text and copy it." else "Checking every word with Roblox's filter. This takes a few minutes; keep this screen open.", 620),
		box,
		UI.button("‹ Home", go("home")),
	}
end
local function howTo()
	local function para(t)
		return UI.text(t, 16, { width = 620, align = Enum.TextXAlignment.Left })
	end
	return {
		UI.title("How to play", true),
		para("You start with a 4-letter word and have to reach POOP."),
		para("Each step, change exactly one letter to make another real word. For example: BOOK → BOOP → POOP."),
		para("Letters that already match POOP turn brown. Fewer words is better, and in most modes faster is better too."),
		para("Play: create a lobby and share its 4-letter code with players in this server, or join a public lobby. The host picks the scoring system."),
		para("Poople Dojo: practice sets that teach the fastest lines, and earn Dojo XP."),
		para("Unlimited: every start word once. Solve them all without Hint or Skip and your name turns golden."),
		para("Daily Poople: one word a day, the same for everyone."),
		UI.button("‹ Home", go("home")),
	}
end

local pubBox = nil
local function pubRows()
	if not pubs then
		return { UI.hint("Loading public lobbies…") }
	elseif #pubs == 0 then
		return { UI.hint("No public lobbies in this server right now. Create one!") }
	end
	local out = {}
	local function group(title, inGame)
		local n = 0
		for _, l in pubs do
			if l.inGame == inGame then
				n += 1
			end
		end
		if n == 0 then
			return
		end
		table.insert(out, UI.text(`{title} ({n})`, 14, { weight = Enum.FontWeight.Bold, color = C.muted }))
		for _, l in pubs do
			if l.inGame == inGame then
				local full = l.players >= l.limit
				local meta = `Host: {l.host} · {(MODES[l.mode] or { l.mode })[1]}`
				if l.inGame then
					meta ..= if l.mode == "golf" then ` · round {l.round} of {l.rounds}` else ` · round {l.round}, first to {l.target}`
				end
				local b = UI.new("TextButton", { Text = "", BackgroundColor3 = C.white, Size = UDim2.new(0, 420, 0, 74), AutoButtonColor = not full, Active = not full }, {
					UI.corner(10), UI.stroke(),
					UI.new("TextLabel", { BackgroundTransparency = 1, Text = l.name, TextSize = 16, FontFace = UI.font(Enum.FontWeight.Bold), TextColor3 = C.text, TextXAlignment = Enum.TextXAlignment.Left,
						Position = UDim2.new(0, 12, 0, 6), Size = UDim2.new(1, -24, 0, 22), TextTruncate = Enum.TextTruncate.AtEnd }),
					UI.new("TextLabel", { BackgroundTransparency = 1, Text = meta, TextSize = 13, FontFace = UI.font(), TextColor3 = C.muted, TextXAlignment = Enum.TextXAlignment.Left,
						Position = UDim2.new(0, 12, 0, 28), Size = UDim2.new(1, -24, 0, 18), TextTruncate = Enum.TextTruncate.AtEnd }),
					UI.new("TextLabel", { BackgroundTransparency = 1, Text = `{l.players} / {l.limit} players`, TextSize = 13, FontFace = UI.font(Enum.FontWeight.SemiBold), TextColor3 = C.text,
						TextXAlignment = Enum.TextXAlignment.Left, Position = UDim2.new(0, 12, 0, 48), Size = UDim2.new(0.5, 0, 0, 18) }),
				})
				local pill = UI.pill(if full then "Full" elseif l.inGame then "Spectate, play next round" else "Join", not full)
				pill.AnchorPoint, pill.Position = Vector2.new(1, 0), UDim2.new(1, -12, 0, 44)
				pill.Parent = b
				if not full then
					b.Activated:Connect(function()
						A.send({ t = "join", code = l.code })
					end)
				end
				table.insert(out, b)
			end
		end
	end
	group("Waiting to start", false)
	group("Game in progress", true)
	return out
end
local function play()
	local a, b, c = head()
	local code = UI.input(A.code or "", "CODE", 150, { size = 22 })
	code:GetPropertyChangedSignal("Text"):Connect(function()
		local t = string.sub(string.upper((string.gsub(code.Text, "[^%a]", ""))), 1, 4)
		if t ~= code.Text then
			code.Text = t
		end
		A.code = t
	end)
	local function join()
		if #(A.code or "") == 4 then
			A.send({ t = "join", code = A.code })
		else
			showToast("Enter a 4-letter lobby code")
		end
	end
	code.FocusLost:Connect(function(enter)
		if enter then
			join()
		end
	end)
	pubBox = UI.col(pubRows(), 8, 440)
	return {
		a, b, c,
		UI.card({
			UI.button("Create lobby", function()
				A.send({ t = "create" })
			end, { primary = true, width = 300 }),
			UI.hint("or join one with its code"),
			UI.row({ code, UI.button("Join", join, { width = 100 }) }, 8),
			UI.hint("Lobby codes work for players in this server. Use Roblox's invite to bring friends here.", 400),
		}, 460),
		UI.text("Public lobbies", 20, { weight = Enum.FontWeight.ExtraBold }),
		pubBox,
		UI.button("‹ Home", go("home"), { height = 36, size = 14 }),
	}
end
task.spawn(function()
	while true do
		if A.route == "play" and not S and A.data then
			local ok, res = pcall(Call.InvokeServer, Call, "lobbies")
			if ok and type(res) == "table" then
				pubs = res
				if pubBox and pubBox.Parent and A.route == "play" and not S then
					for _, ch in pubBox:GetChildren() do
						if ch:IsA("GuiObject") then
							ch:Destroy()
						end
					end
					fill(pubBox, pubRows())
				end
			end
		end
		task.wait(4)
	end
end)

-- Leaderboards: top 100 per board. Ranked is a placeholder until that mode exists.
local LBS = {
	dojo = { "Dojo", "Dojo XP, out of 1000. Every word marked Complete in the Dojo sets earns XP; longer words earn more.", function(v) return v .. " XP" end },
	unlimited = { "Unlimited", "Words solved in Unlimited with no Hint or Skip. Solving every word turns a name golden.", function(v) return plural(v, "word") end },
	party = { "Party", "Party score from 1 to 1000, from multiplayer games: win rate, rounds solved, shortest paths and speed.", function(v) return tostring(v) end },
	ranked = { "Ranked", "", nil },
}
local function leaderboards()
	local tabs = {}
	for i, k in { "dojo", "unlimited", "party", "ranked" } do
		tabs[i] = UI.button(LBS[k][1], function()
			lbTab = k
			render()
		end, { primary = k == lbTab, width = 120, height = 36 })
	end
	local rows, fmt = {}, LBS[lbTab][3]
	local list = lb and lb[lbTab]
	if lbTab == "ranked" then
		rows = { UI.text("Coming soon", 22, { weight = Enum.FontWeight.ExtraBold }), UI.hint("Ranked mode is not out yet.") }
	elseif lb == false then
		rows = { UI.hint("Could not load the leaderboards.") }
	elseif not list then
		rows = { UI.hint("Loading…") }
	elseif #list == 0 then
		rows = { UI.hint("Nobody is on this board yet.") }
	else
		for i, r in list do
			rows[i] = UI.new("Frame", { BackgroundColor3 = if r.userId == me.UserId then C.tile else C.white, BorderSizePixel = 0, Size = UDim2.new(0, 480, 0, 34) }, {
				UI.corner(6),
				UI.new("TextLabel", { BackgroundTransparency = 1, Text = tostring(i), TextSize = 15, FontFace = UI.font(Enum.FontWeight.Bold), TextColor3 = C.muted, Size = UDim2.new(0, 44, 1, 0) }),
				UI.new("TextLabel", { BackgroundTransparency = 1, Text = r.name, TextSize = 16, FontFace = UI.font(Enum.FontWeight.Bold), TextColor3 = if r.gold then C.gold else C.text,
					TextXAlignment = Enum.TextXAlignment.Left, Position = UDim2.new(0, 48, 0, 0), Size = UDim2.new(1, -180, 1, 0), TextTruncate = Enum.TextTruncate.AtEnd }),
				UI.new("TextLabel", { BackgroundTransparency = 1, Text = fmt(r.v), TextSize = 16, FontFace = UI.font(Enum.FontWeight.Bold), TextColor3 = C.text,
					TextXAlignment = Enum.TextXAlignment.Right, Position = UDim2.new(1, -132, 0, 0), Size = UDim2.new(0, 120, 1, 0) }),
			})
		end
	end
	local u, party = Practice.unl(), Score.party(A.data.stats)
	return {
		UI.title("Leaderboards", true),
		UI.row(tabs, 6),
		UI.sub(LBS[lbTab][2]),
		UI.card(rows, 520),
		UI.text(`You: <b>{Practice.xp()}</b> Dojo XP · <b>{u.total}</b> Unlimited · Party score <b>{if party > 0 then party else "–"}</b>`, 15, { rich = true, color = C.muted }),
		UI.hint("Boards refresh every couple of minutes."),
		UI.button("‹ Home", go("home"), { height = 36, size = 14 }),
	}
end

-- Lobby -------------------------------------------------------------------------------------------------------
local function summary()
	local s = S.settings
	local m = s.mode
	local parts = { MODES[m][1] }
	if m == "shortest" or m == "golf" then
		table.insert(parts, `{s.timeLimit}s time limit`)
	end
	if m == "fts" then
		table.insert(parts, `{s.bonusTime}s bonus time`)
	end
	table.insert(parts, if m == "golf" then `best of {s.rounds} rounds` else `first to {s.target}`)
	table.insert(parts, "up to " .. plural(s.playerLimit, "player"))
	table.insert(parts, if s.undo then "undo on" else "undo off")
	return table.concat(parts, " · ")
end
local function setting(k, v)
	local s = table.clone(S.settings)
	s[k] = v
	A.send({ t = "settings", settings = s })
end
local function settingsModal()
	local s = S.settings
	local m = s.mode
	local function num(k, label, lo, hi)
		return UI.field(label, UI.number(s[k], lo, hi, function(v)
			setting(k, v)
		end), 420)
	end
	local name = UI.input(s.name or "", self().name .. "'s lobby", 220, { size = 15, height = 36 })
	name.FocusLost:Connect(function()
		local t = string.sub(name.Text, 1, 24)
		if t ~= (s.name or "") then
			setting("name", t)
		end
	end)
	local modes = {}
	for i, k in MODE_ORDER do
		modes[i] = UI.button(MODES[k][1], function()
			setting("mode", k)
		end, { primary = k == m, width = 200, height = 34, size = 14 })
	end
	return modal({
		UI.text("Lobby settings", 22, { weight = Enum.FontWeight.ExtraBold }),
		UI.field("Public lobby", UI.check(s.public, function(v)
			setting("public", v)
		end), 420),
		UI.hint(if s.public then "Listed on the Play screen; anyone in this server can join." else "Only players with the code can join.", 420),
		UI.field("Lobby name", name, 420),
		num("playerLimit", "Player limit", 1, 8),
		UI.text("Scoring system", 16, { weight = Enum.FontWeight.SemiBold }),
		UI.wrap(modes, 420, 6),
		UI.hint(MODES[m][2], 420),
		if m == "shortest" or m == "golf" then num("timeLimit", "Time limit (seconds)", 5, 60) else nil,
		if m == "fts" then num("bonusTime", "Bonus time limit (seconds)", 5, 60) else nil,
		if m == "golf" then num("rounds", "Best of (rounds)", 1, 100) else num("target", "First to (points)", if m == "ranked" then 0 else 1, if m == "ranked" then 200 else 100),
		if m == "ranked" then UI.hint(`Currently, first place scores {plural(#S.players, "point")}`, 420) else nil,
		UI.field("Undos allowed", UI.check(s.undo, function(v)
			setting("undo", v)
		end), 420),
		UI.button("Done", function()
			settingsOpen = false
			render()
		end, { primary = true, width = 200 }),
	}, 480)
end
local function invite()
	task.spawn(function()
		local ok, can = pcall(SocialService.CanSendGameInviteAsync, SocialService, me)
		if not ok or not can then
			return showToast("Invites aren't available here")
		end
		local opts = Instance.new("ExperienceInviteOptions")
		opts.PromptMessage = "Invite friends to your Poople lobby"
		opts.LaunchData = S.code
		pcall(SocialService.PromptGameInvite, SocialService, me, opts)
	end)
end
local function lobby()
	local p = self()
	local host = p
	for _, q in S.players do
		if q.id == S.hostId then
			host = q
		end
	end
	local rows = {}
	for i, q in S.players do
		rows[i] = UI.new("Frame", { BackgroundColor3 = C.white, Size = UDim2.new(0, 440, 0, 44) }, {
			UI.corner(9), UI.stroke(), UI.pad(12, 0),
			UI.new("TextLabel", { BackgroundTransparency = 1, RichText = true, Text = nameText(q, true), TextSize = 16, FontFace = UI.font(), TextColor3 = C.text,
				TextXAlignment = Enum.TextXAlignment.Left, Size = UDim2.new(1, -190, 1, 0), TextTruncate = Enum.TextTruncate.AtEnd }),
		})
		local right = UI.row({ UI.pill(if q.offline then "Disconnected" elseif q.ready then "Ready" else "Not ready", q.ready and not q.offline), kickBtn(q) }, 6)
		right.AnchorPoint, right.Position = Vector2.new(1, 0.5), UDim2.new(1, 0, 0.5, 0)
		right.Parent = rows[i]
	end
	return {
		UI.hint("Lobby code — share it with players in this server"),
		UI.text(S.code, 56, { weight = Enum.FontWeight.ExtraBold, color = C.brown }),
		UI.button("Invite friends", invite, { height = 36, size = 14 }),
		UI.row({ UI.text(if S.settings.name ~= "" then S.settings.name else host.name .. "'s lobby", 18, { weight = Enum.FontWeight.Bold }), UI.pill(if S.settings.public then "Public" else "Private", S.settings.public) }, 8),
		UI.col(rows, 6),
		UI.text(summary(), 14, { color = C.muted, width = 620 }),
		UI.row({
			UI.button(if p.ready then "Unready" else "Ready", function()
				A.send({ t = "ready" })
			end, { width = 120 }),
			if isHost() then UI.button("Start game", function()
				A.send({ t = "start" })
			end, { primary = true, width = 140 }) else nil,
			UI.button("Leave", function()
				A.send({ t = "leave" })
			end, { width = 100 }),
		}, 10),
		UI.button("Play Unlimited while you wait", function()
			Practice.openUnlimited(true)
			render()
		end),
		if isHost() then UI.button("Lobby settings", function()
			settingsOpen = true
			render()
		end, { primary = true }) else UI.hint("Waiting for the host to start the game"),
	}
end

-- Game --------------------------------------------------------------------------------------------------------
local function sorted()
	local act, wait = {}, {}
	for _, p in S.players do
		table.insert(if p.waiting then wait else act, p)
	end
	table.sort(act, function(a, b)
		if a.score ~= b.score then
			return if golf() then a.score < b.score else a.score > b.score
		end
		return a.id < b.id
	end)
	return act, wait
end
local function statusText(p)
	if p.offline then
		return "Disconnected"
	elseif p.waiting then
		return "Joins next round"
	elseif p.status == "gaveup" then
		return "🏳️ Gave up"
	elseif S.settings.mode == "shortest" and S.state ~= "roundEnd" and p.count == nil then
		return if p.status == "finished" then "Finished" else "?"
	elseif p.status == "finished" then
		return "Finished in " .. p.count
	end
	return plural(p.count or 0, "word")
end
local function goalText()
	return if golf() then `Round {S.round} of {S.settings.rounds}` else `Round {S.round} · first to {S.settings.target}`
end
local function sidebar()
	local act, wait = sorted()
	local rows = { UI.text(if golf() then "Scores (low wins)" else "Scores", 16, { weight = Enum.FontWeight.ExtraBold }) }
	local function row(p)
		local f = UI.new("Frame", { BackgroundColor3 = if p.id == S.you then C.tile else C.white, Size = UDim2.new(0, 210, 0, 48), BackgroundTransparency = if p.waiting then 0.5 else 0 }, {
			UI.corner(8), UI.stroke(),
			UI.new("TextLabel", { BackgroundTransparency = 1, Text = if p.waiting then "–" else tostring(p.score), TextSize = 20, FontFace = UI.font(Enum.FontWeight.ExtraBold), TextColor3 = C.brown, Size = UDim2.new(0, 44, 1, 0) }),
			UI.new("TextLabel", { BackgroundTransparency = 1, RichText = true, Text = nameText(p, true), TextSize = 14, FontFace = UI.font(), TextColor3 = C.text, TextXAlignment = Enum.TextXAlignment.Left,
				Position = UDim2.new(0, 46, 0, 5), Size = UDim2.new(1, -52, 0, 18), TextTruncate = Enum.TextTruncate.AtEnd }),
			UI.new("TextLabel", { BackgroundTransparency = 1, Text = statusText(p), TextSize = 13, FontFace = UI.font(), TextColor3 = C.muted, TextXAlignment = Enum.TextXAlignment.Left,
				Position = UDim2.new(0, 46, 0, 25), Size = UDim2.new(1, -52, 0, 16) }),
		})
		table.insert(rows, f)
		local k = kickBtn(p)
		if k then
			table.insert(rows, k)
		end
	end
	for _, p in act do
		row(p)
	end
	for _, p in wait do
		row(p)
	end
	table.insert(rows, leaveBtn(210))
	return UI.col(rows, 6, 210)
end
local function specCards()
	local cards = {}
	for _, p in (sorted()) do
		if p.path then
			table.insert(cards, UI.new("Frame", { BackgroundColor3 = C.white, AutomaticSize = Enum.AutomaticSize.Y, Size = UDim2.new(0, 170, 0, 0) }, {
				UI.corner(10), UI.stroke(), UI.pad(8), UI.list("v", 6),
				UI.text(p.name .. (if p.id == S.you then " (you)" else ""), 14, { weight = Enum.FontWeight.Bold, width = 150 }),
				UI.board(p.path, { small = true }),
				UI.text(statusText(p), 13, { color = C.muted }),
			}))
		end
	end
	return cards
end
local function withSide(main)
	local f = UI.new("Frame", { BackgroundTransparency = 1, AutomaticSize = Enum.AutomaticSize.XY, Size = UDim2.new() }, {
		UI.list("h", 24, Enum.HorizontalAlignment.Center, Enum.VerticalAlignment.Top), sidebar(), UI.col(main, 12, 500),
	})
	return { f }
end
local function timer(size, min)
	local t = secsLeft()
	timerMin = min or 0
	timerLabel = UI.text(tostring(math.max(timerMin, t or 0)), size, { weight = Enum.FontWeight.ExtraBold, color = if (t or 99) <= 5 and size < 60 then C.danger else C.brown })
	return timerLabel
end
local function game()
	local p, s = self(), S.settings
	local main = {
		UI.text(if S.startWord then S.startWord .. " → POOP" else " ", 30, { weight = Enum.FontWeight.ExtraBold }),
		UI.text(`{MODES[s.mode][1]} · {goalText()}`, 15, { color = C.muted }),
		if S.first then UI.text(`{S.first.name} finished in {S.first.len}!`, 16, { weight = Enum.FontWeight.Bold, color = C.brown }) else nil,
		if S.endsAt and S.state == "playing" then timer(30) else nil,
	}
	if p.waiting then
		table.insert(main, UI.text("Spectating — you'll join the next round.", 16, { weight = Enum.FontWeight.SemiBold }))
		if S.state == "playing" then
			table.insert(main, UI.wrap(specCards(), 500, 10))
		end
	else
		local playing = p.status == "playing"
		local path = p.path or {}
		table.insert(main, UI.row({
			if s.undo then UI.button("↶ Undo", function()
				if playing and #path > 1 then
					A.typed = ""
					table.remove(path)
					A.send({ t = "undo" })
					render()
				end
			end, { disabled = not (playing and #path > 1), width = 120 }) else nil,
			UI.button("Give up", function()
				A.send({ t = "giveup" })
			end, { disabled = not playing, width = 120 }),
			UI.button("Spectate", function()
				spec = true
				render()
			end, { disabled = playing or S.state ~= "playing", width = 120 }),
		}))
		table.insert(main, A.board(path, playing and path[#path] ~= TARGET and S.state == "playing"))
		table.insert(main, A.msgLabel())
		if A.hintOn and playing and hint and hint.from == path[#path] then
			table.insert(main, UI.text(`{#hint.path - 1} to go: {table.concat(hint.path, " → ", 2)}`, 14, { color = C.muted, width = 480 }))
		end
		if playing and S.state == "playing" then
			table.insert(main, A.keyboard())
		elseif S.state == "playing" then
			table.insert(main, UI.text((if p.status == "finished" then `Finished in {p.count}!` else "🏳️ You gave up.") .. " Waiting for the round to end…", 16, { weight = Enum.FontWeight.SemiBold, width = 480 }))
		end
	end
	local m = nil
	if S.state == "countdown" then
		m = UI.new("Frame", { BackgroundTransparency = 1, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), AutomaticSize = Enum.AutomaticSize.XY }, { UI.list("v", 8) })
		local g = UI.text(goalText(), 20, { weight = Enum.FontWeight.Bold, color = C.white })
		g.LayoutOrder, g.Parent = 1, m
		local n = timer(140, 1)
		n.TextColor3, n.LayoutOrder, n.Parent = C.white, 2, m
	elseif spec and S.state == "playing" and not p.waiting and p.status ~= "playing" then
		m = modal({
			UI.text("Spectating", 22, { weight = Enum.FontWeight.ExtraBold }),
			UI.wrap(specCards(), 560, 10),
			UI.button("Close", function()
				spec = false
				render()
			end, { width = 160 }),
		}, 620)
	end
	return withSide(main), m
end
local function roundEnd()
	local act = sorted()
	local cards = {}
	for i, p in act do
		local win = S.gameOver and table.find(S.winners, p.id)
		cards[i] = UI.new("Frame", { BackgroundColor3 = C.white, AutomaticSize = Enum.AutomaticSize.Y, Size = UDim2.new(0, 170, 0, 0) }, {
			UI.corner(10), UI.stroke(if win then C.brown else C.border, if win then 3 else 1.5), UI.pad(8), UI.list("v", 6),
			UI.text(p.name, 14, { weight = Enum.FontWeight.Bold, width = 150 }),
			UI.text("+" .. tostring(p.roundPoints or 0), 18, { weight = Enum.FontWeight.ExtraBold, color = C.brown }),
			UI.board(p.path or {}, { small = true }),
			UI.text(if p.status == "finished" then plural(p.count or 0, "word") else "🏳️ Gave up", 13, { color = C.muted }),
			UI.text(tostring(p.score), 16, { weight = Enum.FontWeight.Bold }),
		})
	end
	local short = S.shortest or {}
	local label = if S.gameOver then "Final results" else "Next round"
	return withSide({}), modal({
		UI.text(`Round {S.round} results{if S.gameOver then " · final round" else ""}`, 22, { weight = Enum.FontWeight.ExtraBold }),
		UI.wrap(cards, 720, 10),
		UI.text(`Shortest path ({plural(#short - 1, "word")})`, 14, { weight = Enum.FontWeight.Bold, color = C.muted }),
		UI.wrap((function()
			local r = {}
			for i, w in short do
				r[i] = UI.tiles(w, { small = true })
			end
			return r
		end)(), 720, 10),
		UI.row({ UI.text(label .. " in", 14, { color = C.muted }), timer(16), UI.text("s", 14, { color = C.muted }) }, 4),
		UI.row({
			if isHost() then UI.button(label, function()
				A.send({ t = "next" })
			end, { primary = true, width = 180 }) else nil,
			leaveBtn(180),
		}, 10),
	}, 780)
end
local function gameEnd()
	local act = sorted()
	local function secs(ms)
		return string.format("%.1fs", ms / 1000)
	end
	local names = {}
	for _, p in act do
		if table.find(S.winners, p.id) then
			table.insert(names, p.name)
		end
	end
	local function rank(p)
		local r = 1
		for _, q in act do
			if (golf() and q.score < p.score) or (not golf() and q.score > p.score) then
				r += 1
			end
		end
		return r
	end
	local function stat(v, label)
		return UI.col({ UI.text(tostring(v), 16, { weight = Enum.FontWeight.Bold }), UI.text(label, 12, { color = C.muted }) }, 2)
	end
	local rows = {}
	for i, p in act do
		local st, r = p.stats or {}, rank(p)
		rows[i] = UI.new("Frame", { BackgroundColor3 = C.white, AutomaticSize = Enum.AutomaticSize.Y, Size = UDim2.new(0, 700, 0, 0) }, {
			UI.corner(10), UI.stroke(if r == 1 then C.brown else C.border, if r == 1 then 3 else 1.5), UI.pad(12, 10), UI.list("v", 8),
			UI.row({
				UI.text(tostring(r), 22, { weight = Enum.FontWeight.ExtraBold, color = C.muted, width = 40 }),
				UI.text(nameText(p) .. (if p.id == S.you then ' <font color="#4b4b4b">(you)</font>' else ""), 18, { rich = true, width = 480, align = Enum.TextXAlignment.Left }),
				UI.text(tostring(p.score), 24, { weight = Enum.FontWeight.ExtraBold, color = C.brown, width = 100 }),
			}, 8),
			UI.row({
				stat(`{st.solved or 0} / {st.played or 0}`, "solved"), stat(st.perfect or 0, "shortest paths"), stat(st.firsts or 0, "first to finish"),
				stat("+" .. tostring(st.over or 0), "words over shortest"), stat(if (st.solved or 0) > 0 then secs(st.time / st.solved) else "–", "avg time"),
				stat(if (st.time or 0) > 0 then string.format("%.2f", st.words / (st.time / 1000)) else "–", "words / sec"),
			}, 22),
		})
	end
	local awards = {}
	local function top(f, label, fmt)
		local best
		for _, p in act do
			local v = p.stats and f(p.stats)
			if v ~= nil and (not best or v > f(best.stats)) then
				best = p
			end
		end
		if best and (fmt or f(best.stats) > 0) then
			table.insert(awards, UI.new("Frame", { BackgroundColor3 = C.tile, AutomaticSize = Enum.AutomaticSize.XY }, {
				UI.corner(10), UI.pad(14, 8), UI.list("v", 2),
				UI.text(label, 12, { color = C.muted }), UI.text(best.name, 16, { weight = Enum.FontWeight.Bold }),
				UI.text(if fmt then fmt(best.stats) else tostring(f(best.stats)), 14, { color = C.brown, weight = Enum.FontWeight.Bold }),
			}))
		end
	end
	if #act > 1 then
		top(function(s) return if s.best == nil then nil else -s.best end, "Fastest solve", function(s) return secs(s.best) end)
		top(function(s) return s.perfect end, "Most shortest paths")
		top(function(s) return s.firsts end, "Most first finishes")
	end
	return {
		UI.text("GAME OVER", 14, { weight = Enum.FontWeight.Bold, color = C.muted }),
		UI.title(`{table.concat(names, " & ")} win{if #names == 1 then "s" else ""}!`, true),
		UI.sub(`{if S.walkover then "Everyone else left · " else ""}{MODES[S.settings.mode][1]} · {plural(S.round, "round")} played`),
		if #awards > 0 then UI.row(awards, 10) else nil,
		UI.text("Final rankings" .. (if golf() then " (low wins)" else ""), 18, { weight = Enum.FontWeight.ExtraBold }),
		UI.col(rows, 8),
		UI.row({
			if isHost() then UI.button("Back to lobby", function()
				A.send({ t = "next" })
			end, { primary = true, width = 180 }) else UI.hint("Waiting for the host to return to the lobby"),
			leaveBtn(180),
		}, 10),
	}
end

-- Render ------------------------------------------------------------------------------------------------------
local function clear(parent)
	for _, ch in parent:GetChildren() do
		if ch:IsA("GuiObject") then
			ch:Destroy()
		end
	end
end
local shown = nil
function render()
	local box = UserInputService:GetFocusedTextBox()
	if box and box:IsDescendantOf(gui) then
		pending = true
		return
	end
	pending = false
	timerLabel, focusRow, pubBox = nil, nil, nil
	Graph.detach()
	local kids, m
	local which
	if not A.data then
		which, kids = "loading", { UI.title("Poople Party"), UI.sub("Loading…") }
	elseif S then
		which = S.state
		if S.state ~= "lobby" then
			Practice.closeLobbyGame()
		end
		if S.state == "lobby" then
			kids = lobby()
			local g = Practice.lobbyGame()
			if g then
				m = modal(g, 620)
			elseif settingsOpen and isHost() then
				m = settingsModal()
			end
		elseif S.state == "roundEnd" then
			kids, m = roundEnd()
		elseif S.state == "gameEnd" then
			kids = gameEnd()
		else
			kids, m = game()
		end
	else
		which = A.route
		if Practice.graphOpen() then
			which, kids = "graph", Graph.view(A, Practice)
		elseif A.route == "play" then
			kids = play()
		elseif A.route == "lb" then
			kids = leaderboards()
		elseif A.route == "how" then
			kids = howTo()
		elseif A.route == "audit" then
			kids = auditView()
		elseif A.route == "home" then
			kids = home()
		else
			kids = Practice.view()
		end
	end
	local pos = if which == shown then page.CanvasPosition else Vector2.zero
	shown = which
	clear(page)
	clear(overlay)
	fill(page, kids)
	overlay.Visible = m ~= nil
	if m then
		m.Parent = overlay
	end
	page.CanvasPosition = pos
	-- Keep the row being typed in view.
	local row = focusRow
	if row and not m then
		task.defer(function()
			if row.Parent then
				local over = row.AbsolutePosition.Y + row.AbsoluteSize.Y + 150 * scale.Scale - (page.AbsolutePosition.Y + page.AbsoluteSize.Y)
				if over > 0 then
					page.CanvasPosition += Vector2.new(0, over / scale.Scale)
				end
			end
		end)
	end
end
A.render = render
UserInputService.TextBoxFocusReleased:Connect(function()
	task.defer(function()
		if pending then
			render()
		end
	end)
end)
task.spawn(function()
	while true do
		task.wait(0.2)
		if timerLabel and timerLabel.Parent then
			local t = math.max(timerMin, secsLeft() or 0)
			timerLabel.Text = tostring(t)
		end
	end
end)

-- Typing ------------------------------------------------------------------------------------------------------
function key(k)
	if settingsOpen and S and S.state == "lobby" then
		return
	end
	if S and S.state ~= "lobby" then
		local p = self()
		if S.state ~= "playing" or p.status ~= "playing" or not p.path then
			return
		end
		if k == "Enter" then
			local bad = Rules.problem(G, p.path[#p.path], A.typed)
			if bad then
				return A.flash(bad)
			end
			A.send({ t = "word", word = A.typed })
			table.insert(p.path, A.typed)
			p.count = #p.path - 1
			A.typed, A.msg = "", ""
			render()
		elseif k == "Backspace" then
			A.typed = string.sub(A.typed, 1, -2)
			render()
		elseif #k == 1 and #A.typed < 4 then
			A.typed ..= k
			render()
		end
		return
	end
	if not S or Practice.inLobbyGame() then
		Practice.key(k)
	end
end
UserInputService.InputBegan:Connect(function(input, processed)
	if processed or input.UserInputType ~= Enum.UserInputType.Keyboard or not A.data then
		return
	end
	local kc = input.KeyCode
	if kc == Enum.KeyCode.Return or kc == Enum.KeyCode.KeypadEnter then
		key("Enter")
	elseif kc == Enum.KeyCode.Backspace then
		key("Backspace")
	elseif kc == Enum.KeyCode.Backquote and owner then
		A.hintOn = not A.hintOn
		if A.hintOn and S then
			A.send({ t = "hint" })
		end
		render()
	elseif #kc.Name == 1 and string.match(kc.Name, "%u") then
		key(kc.Name)
	end
end)

-- Server messages ---------------------------------------------------------------------------------------------
Practice = require(script.Practice)(A)
Graph = require(script.Graph)
Net.OnClientEvent:Connect(function(m)
	if type(m) ~= "table" then
		return
	end
	if m.t == "hello" then
		A.data, saved, owner = m.data, m.saved, m.owner
		A.data.dojo = if type(A.data.dojo) == "table" then A.data.dojo else {}
		for _, k in { "st", "run", "rnd" } do
			if type(A.data.dojo[k]) ~= "table" then
				A.data.dojo[k] = {}
			end
		end
		A.data.daily = if type(A.data.daily) == "table" then A.data.daily else {}
		A.data.stats = if type(A.data.stats) == "table" then A.data.stats else {}
		if m.launch then
			A.send({ t = "join", code = m.launch })
		end
		render()
	elseif m.t == "state" then
		local was = S
		S = m
		A.S = S
		if not was or was.state ~= S.state or was.round ~= S.round then
			A.typed, A.msg, spec, hint = "", "", false, nil
			if S.state ~= "lobby" then
				settingsOpen = false
			end
		end
		if A.hintOn and S.state == "playing" then
			local p = self()
			local last = p.path and p.path[#p.path]
			if p.status == "playing" and last and last ~= TARGET and not (hint and hint.from == last) then
				A.send({ t = "hint" })
			end
		end
		render()
	elseif m.t == "left" then
		S, A.S, settingsOpen, confirmLeave = nil, nil, false, false
		Practice.closeLobbyGame()
		A.route = "play"
		A.typed, A.msg = "", ""
		render()
	elseif m.t == "reject" then
		A.send({ t = "sync" })
		A.flash(tostring(m.msg))
	elseif m.t == "error" or m.t == "note" then
		showToast(tostring(m.msg or m.text))
	elseif m.t == "hint" then
		hint = if m.path then m else nil
		render()
	elseif m.t == "stats" and A.data then
		A.data.stats = m.stats
	end
end)
render()
A.send({ t = "hello" })

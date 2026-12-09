--!nonstrict
-- The Poople graph: every word at the website's positions, coloured by family, with its links.
-- Built once and kept between screens, because it is several thousand interface objects.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Shared = ReplicatedStorage:WaitForChild("Poople")
local Rules = require(Shared.Rules)
local Game = require(Shared.Game)
local UI = require(script.Parent.UI)
local C, G = UI.C, Game.graph
local DIST, TARGET = G.dist, Rules.TARGET

local COLORS = {
	BOOP = "e6194b", COOP = "f58231", GOOP = "3cb44b", HOOP = "4363d8", LOOP = "911eb4", PLOP = "42d4f4",
	POMP = "f032e6", POOF = "a9d62f", POOL = "469990", POOR = "e0b800", PROP = "000075",
}
local ORDER = { "BOOP", "COOP", "GOOP", "HOOP", "LOOP", "PLOP", "POMP", "POOF", "POOL", "POOR", "PROP" }
local TIE3, OFF, EDGE = Color3.fromHex("9a9aa0"), Color3.fromHex("d6d6dc"), Color3.fromHex("e4e4ea")
local BW, BH, DOT, LINES_MAX = 560, 440, 16, 60

local Graph = {}
local box, world, wscale, hi, tip, linesBox
local nodes, byWord, edges = {}, {}, {}
local cam = { x = 0, y = 0, z = 0.16 }
local sel, query, linksOn = nil, "", true

local function apply()
	wscale.Scale = cam.z
	world.Position = UDim2.new(0.5, -cam.x * cam.z, 0.5, -cam.y * cam.z)
end
local function line(a, b, color, thick, parent, z)
	local dx, dy = b.x - a.x, b.y - a.y
	return UI.new("Frame", {
		BackgroundColor3 = color, BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset((a.x + b.x) / 2, (a.y + b.y) / 2),
		Size = UDim2.fromOffset(math.sqrt(dx * dx + dy * dy), thick), Rotation = math.deg(math.atan2(dy, dx)), ZIndex = z or 1, Parent = parent,
	})
end
-- Links are drawn one screen pixel thick whatever the zoom.
local thickAt = 0
local function rethick()
	if math.abs(cam.z - thickAt) / cam.z < 0.25 then
		return
	end
	thickAt = cam.z
	local t = 1 / cam.z
	for _, e in edges do
		e.Size = UDim2.fromOffset(e.Size.X.Offset, t)
	end
end

local function build()
	box = UI.new("Frame", { BackgroundColor3 = C.white, Size = UDim2.fromOffset(BW, BH), ClipsDescendants = true, Active = true }, { UI.corner(12), UI.stroke() })
	wscale = UI.new("UIScale", {})
	world = UI.new("Frame", { BackgroundTransparency = 1, Size = UDim2.fromOffset(0, 0), Parent = box }, { wscale })
	local links = UI.new("Frame", { Name = "Links", BackgroundTransparency = 1, Size = UDim2.new(), Parent = world })
	hi = UI.new("Frame", { Name = "Highlight", BackgroundTransparency = 1, Size = UDim2.new(), ZIndex = 5, Parent = world })
	tip = UI.new("TextLabel", { BackgroundColor3 = C.text, TextColor3 = C.white, TextSize = 14, FontFace = UI.font(Enum.FontWeight.Bold), AutomaticSize = Enum.AutomaticSize.XY,
		Visible = false, ZIndex = 10, Parent = box }, { UI.corner(6), UI.pad(8, 4) })
	Graph.links = links

	local pos, fam = Game.layout.all, {}
	for _, root in ORDER do
		local f = Game.layout.fams[root]
		if f then
			for _, i in f.i do
				fam[i] = fam[i] or {}
				table.insert(fam[i], root)
			end
		end
	end
	for i, w in Game.words do
		local f = fam[i] or {}
		local col = if w == TARGET then C.brown elseif DIST[w] == nil then OFF
			elseif #f == 1 then Color3.fromHex(COLORS[f[1]]) elseif #f == 2 then Color3.fromHex(COLORS[f[1]]):Lerp(Color3.fromHex(COLORS[f[2]]), 0.5) else TIE3
		local n = { w = w, x = pos[2 * i - 1], y = pos[2 * i], color = col }
		local s = if w == TARGET then DOT * 2.4 else DOT
		n.dot = UI.new("Frame", { BackgroundColor3 = col, BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(n.x, n.y), Size = UDim2.fromOffset(s, s), ZIndex = 2, Parent = world })
		nodes[i], byWord[w] = n, n
	end
	apply()
	-- The links are added a few hundred at a time so the screen doesn't freeze.
	task.spawn(function()
		local count = 0
		for _, n in nodes do
			for _, y in Rules.neighbors(G, n.w) do
				if n.w < y and byWord[y] then
					table.insert(edges, line(n, byWord[y], EDGE, 1 / cam.z, links, 1))
					count += 1
					if count % 400 == 0 then
						task.wait()
					end
				end
			end
		end
		thickAt = 0
		rethick()
	end)

	-- Drag to move, wheel or pinch to zoom, point at a word to see its neighbours.
	local function toWorld(p)
		local c = box.AbsolutePosition + box.AbsoluteSize / 2
		local s = box.AbsoluteSize.X / BW * cam.z
		return (p.X - c.X) / s + cam.x, (p.Y - c.Y) / s + cam.y, s
	end
	local function nearest(p)
		local x, y, s = toWorld(p)
		local best, bd = nil, (14 / s) ^ 2
		for _, n in nodes do
			local d = (n.x - x) ^ 2 + (n.y - y) ^ 2
			if d < bd then
				best, bd = n, d
			end
		end
		return best
	end
	local function zoom(f, p)
		local x, y = toWorld(p)
		local z = math.clamp(cam.z * f, 0.12, 4)
		cam.x, cam.y = x - (x - cam.x) * cam.z / z, y - (y - cam.y) * cam.z / z
		cam.z = z
		apply()
		rethick()
	end
	Graph.zoom = function(f)
		zoom(f, box.AbsolutePosition + box.AbsoluteSize / 2)
	end
	local drag, moved = nil, 0
	box.InputBegan:Connect(function(i)
		if i.UserInputType == Enum.UserInputType.MouseButton1 or i.UserInputType == Enum.UserInputType.Touch then
			drag, moved = i.Position, 0
		end
	end)
	box.InputChanged:Connect(function(i)
		if i.UserInputType == Enum.UserInputType.MouseWheel then
			zoom(if i.Position.Z > 0 then 1.25 else 0.8, i.Position)
		elseif i.UserInputType == Enum.UserInputType.MouseMovement or i.UserInputType == Enum.UserInputType.Touch then
			if drag then
				local s = box.AbsoluteSize.X / BW * cam.z
				local d = i.Position - drag
				moved += math.abs(d.X) + math.abs(d.Y)
				cam.x -= d.X / s
				cam.y -= d.Y / s
				drag = i.Position
				apply()
			else
				local n = nearest(i.Position)
				tip.Visible = n ~= nil
				if n then
					local rel = (Vector2.new(i.Position.X, i.Position.Y) - box.AbsolutePosition) / (box.AbsoluteSize.X / BW)
					tip.Text = if DIST[n.w] then `{n.w} · {DIST[n.w]} to POOP` else n.w .. " · no route"
					tip.Position = UDim2.fromOffset(rel.X + 12, rel.Y + 12)
				end
			end
		end
	end)
	box.InputEnded:Connect(function(i)
		if drag and (i.UserInputType == Enum.UserInputType.MouseButton1 or i.UserInputType == Enum.UserInputType.Touch) then
			drag = nil
			if moved < 6 then
				local n = nearest(i.Position)
				sel = if n and n.w ~= sel then n.w else nil
				Graph.highlight()
			end
		end
	end)
	UserInputService.InputEnded:Connect(function(i)
		if i.UserInputType == Enum.UserInputType.MouseButton1 or i.UserInputType == Enum.UserInputType.Touch then
			drag = nil
		end
	end)
	box.MouseLeave:Connect(function()
		tip.Visible = false
	end)
end

-- Labels in crowded spots (around POOP) step to the nearest free place beside their dot.
local SPOTS = {}
for dx = -4, 4 do
	for dy = -7, 7 do
		if dx ~= 0 or dy ~= 0 then
			table.insert(SPOTS, { dx, dy, (dx * 2.5) ^ 2 + dy ^ 2 + (if dy < 0 then 0 else 0.5) })
		end
	end
end
table.sort(SPOTS, function(a, b)
	return a[3] < b[3]
end)
local placed = {}
local function label(n, bold)
	if placed[n.w] then
		return
	end
	placed[n.w] = true
	local w, h = 50 / cam.z, 20 / cam.z
	local x, y = n.x, n.y - DOT - h / 2
	for _, s in SPOTS do
		local cx, cy = n.x + s[1] * (w / 2 + DOT), n.y + s[2] * (h / 2 + DOT)
		local free = true
		for _, r in ipairs(placed) do
			if math.abs(r.x - cx) < w and math.abs(r.y - cy) < h then
				free = false
				break
			end
		end
		if free then
			x, y = cx, cy
			break
		end
	end
	table.insert(placed, { x = x, y = y })
	UI.new("TextLabel", { BackgroundColor3 = C.white, BackgroundTransparency = 0.15, Text = n.w, TextSize = 13, FontFace = UI.font(if bold then Enum.FontWeight.ExtraBold else Enum.FontWeight.SemiBold),
		TextColor3 = C.text, AutomaticSize = Enum.AutomaticSize.XY, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(x, y), ZIndex = 7, Parent = hi },
		{ UI.new("UIScale", { Scale = 1 / cam.z }), UI.pad(3, 1) })
end
local function ring(n, color, size)
	UI.new("Frame", { BackgroundColor3 = color, BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(n.x, n.y), Size = UDim2.fromOffset(size, size), ZIndex = 6, Parent = hi })
end

-- Redraws what is lit: the chosen word with the words one and two steps away, and the shortest lines for the typed word.
function Graph.highlight()
	for _, ch in hi:GetChildren() do
		ch:Destroy()
	end
	table.clear(placed)
	local t = 2 / cam.z
	if sel and byWord[sel] then
		local a, seen = byWord[sel], { [sel] = true }
		local one = Rules.neighbors(G, sel)
		for _, y in one do
			seen[y] = true
		end
		for _, y in one do
			for _, z in Rules.neighbors(G, y) do
				if not seen[z] and byWord[z] then
					seen[z] = true
					line(byWord[y], byWord[z], TIE3, t / 2, hi, 5)
					ring(byWord[z], byWord[z].color, DOT * 1.3)
				end
			end
		end
		ring(a, C.text, DOT * 2.4)
		label(a, true)
		for _, y in one do
			line(a, byWord[y], C.brown, t, hi, 5)
			ring(byWord[y], byWord[y].color, DOT * 1.8)
			label(byWord[y])
		end
	end
	local q = query
	if #q == 4 and DIST[q] and q ~= TARGET then
		local r, done = Rules.lines(G, q, LINES_MAX), {}
		for _, l in r.out do
			for i = 1, #l - 1 do
				local k = l[i] .. l[i + 1]
				if not done[k] then
					done[k] = true
					line(byWord[l[i]], byWord[l[i + 1]], C.green, t * 1.5, hi, 5)
					if not done[l[i]] then
						done[l[i]] = true
						ring(byWord[l[i]], C.green, DOT * 1.8)
						label(byWord[l[i]], i == 1)
					end
				end
			end
		end
	end
end

local function result(q)
	if #q < 4 then
		return "Type a 4-letter word."
	elseif not G.words[q] then
		return q .. " is not in the word list."
	elseif q == TARGET then
		return "That is already POOP."
	elseif not DIST[q] then
		return q .. " cannot reach POOP."
	end
	local r = Rules.lines(G, q, LINES_MAX)
	local out = { `{DIST[q]} word{if DIST[q] == 1 then "" else "s"} · {r.total} shortest line{if r.total == 1 then "" else "s"}{if r.total > #r.out then ` (showing the first {#r.out})` else ""}` }
	for _, l in r.out do
		table.insert(out, table.concat(l, " → "))
	end
	return table.concat(out, "\n")
end

function Graph.detach()
	if box then
		box.Parent = nil
	end
end

function Graph.view(A, Practice)
	if not box then
		build()
	end
	local legend = { UI.text("Families", 15, { weight = Enum.FontWeight.Bold }) }
	local function sw(col, text)
		table.insert(legend, UI.new("Frame", { BackgroundTransparency = 1, Size = UDim2.fromOffset(170, 20) }, {
			UI.list("h", 6, Enum.HorizontalAlignment.Left, Enum.VerticalAlignment.Center),
			UI.new("Frame", { BackgroundColor3 = col, BorderSizePixel = 0, Size = UDim2.fromOffset(12, 12) }),
			UI.text(text, 13, { color = C.muted }),
		}))
	end
	for _, f in ORDER do
		sw(Color3.fromHex(COLORS[f]), f)
	end
	sw(Color3.fromHex(COLORS.BOOP):Lerp(Color3.fromHex(COLORS.HOOP), 0.5), "2 families (mixed)")
	sw(TIE3, "3+ families")
	sw(OFF, "no route")
	table.insert(legend, 1, UI.row({
		UI.button("−", function() Graph.zoom(0.7) Graph.highlight() end, { width = 40, height = 34 }),
		UI.button("+", function() Graph.zoom(1.4) Graph.highlight() end, { width = 40, height = 34 }),
		UI.button("Fit", function()
			cam.x, cam.y, cam.z = 0, 0, 0.16
			apply()
			rethick()
			Graph.highlight()
		end, { width = 60, height = 34, size = 14 }),
	}, 4))
	table.insert(legend, 2, UI.button(if linksOn then "Hide links" else "Show links", function()
		linksOn = not linksOn
		Graph.links.Visible = linksOn
		A.render()
	end, { width = 150, height = 34, size = 14 }))

	local input = UI.input(query, "WORD", 160, { size = 22 })
	linesBox = UI.text(result(query), 14, { color = C.muted, width = 720 })
	input:GetPropertyChangedSignal("Text"):Connect(function()
		local t = string.sub(string.upper((string.gsub(input.Text, "[^%a]", ""))), 1, 4)
		if t ~= input.Text then
			input.Text = t
			return
		end
		query = t
		linesBox.Text = result(t)
		Graph.highlight()
	end)
	local main = UI.new("Frame", { BackgroundTransparency = 1, AutomaticSize = Enum.AutomaticSize.XY, Size = UDim2.new() }, {
		UI.list("h", 16, Enum.HorizontalAlignment.Center, Enum.VerticalAlignment.Top), box, UI.col(legend, 4, 170),
	})
	return {
		UI.title("Poople graph", true),
		UI.sub("Point at a word to see what it is; click it to light up the words one and two steps away. Scroll to zoom, drag to move."),
		main,
		UI.text("Show the shortest lines to POOP", 15, { weight = Enum.FontWeight.Bold }),
		input, linesBox,
		UI.button("‹ Back to dojo", function()
			Practice.closeGraph()
			A.render()
		end),
	}
end

return Graph

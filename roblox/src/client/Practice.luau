--!nonstrict
-- Poople Dojo, Unlimited, Daily Poople and the solver. Mirrors the practice code in public/client.js.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Poople")
local Rules = require(Shared.Rules)
local Score = require(Shared.Score)
local Daily = require(Shared.Daily)
local Game = require(Shared.Game)
local UI = require(script.Parent.UI)
local C = UI.C
local G = Game.graph
local DIST, TARGET = G.dist, Rules.TARGET

local LONG, OPEN, MAXD, SOLVER_MAX = 8, 4, 11, 100
local GRADE = { g = "Complete", y = "Practicing", r = "Missed" }
local GCOL = { g = C.green, y = C.yellow, r = C.red }
local SETNAMES = {
	roots = "Roots", bigames = "Bigames", trigames = "Trigames", quadgames = "Quadgames", oo = "OO words",
	forced_one_neighbor = "One neighbor (forced)", two_door_two_neighbors = "Two neighbors (two doors)", rare_first_word = "Rare first word",
	one_way_down = "One way down", long_haul_dist8plus = "Long haul (8+ steps)", distance_5 = "Distance 5", distance_6 = "Distance 6", distance_7 = "Distance 7",
	letter_Q = "Letter Q", letter_X = "Letter X", letter_Z = "Letter Z", letter_J = "Letter J", letter_V = "Letter V",
	plural_S_ending_dist4plus = "Plurals ending in S (4+ steps)", vowel_starting = "Vowel starts",
	super_hubs_top50_by_shortest_paths = "Super hubs (top 50)", gateway_words_top30 = "Gateway words (top 30)",
	pattern_CVCV = "CVCV words", pattern_CVVC = "CVVC words", pattern_CCVC = "CCVC words", pattern_VCVC = "VCVC words",
	ends_E = "Ends in E", ends_Y = "Ends in Y", ends_O = "Ends in O", starts_Y = "Starts with Y", double_letters = "Double letters", no_vowels = "No vowels (A E I O U)",
}

local function plural(n, one)
	return `{n} {one}{if n == 1 then "" else "s"}`
end
local function join(path)
	return table.concat(path, " → ")
end

-- A: the app (shared state and helpers from init.client.luau).
return function(A)
	local M = { q = "", solverFrom = "home" }
	local P, D = nil, nil

	local function dojo()
		return A.data.dojo
	end
	local function put(key, value, id)
		A.send({ t = "put", key = key, value = value, id = id })
	end
	local function myXp()
		return Score.dojoXp(Game.xpTable, dojo().st)
	end
	local function unl()
		return Score.unlimited(dojo().unl, #Game.sorted)
	end
	M.xp, M.unl = myXp, unl
	local function xpLine()
		local xp = myXp()
		return UI.col({ UI.text(`<b>{xp}</b> / {Score.XP_MAX} Dojo XP`, 15, { rich = true, color = C.muted }), UI.bar({ { xp / Score.XP_MAX, C.green } }, 300) }, 6)
	end

	-- Menu tree: a new category in the generated Dojo data shows up without code changes.
	local d = Game.dojo
	local CIDX, CTREE = {}, {}
	local function set(id, label, words, x)
		local n = { id = id, label = label, words = words }
		for k, v in x or {} do
			n[k] = v
		end
		return n
	end
	local function sets(key, o, x)
		local r = {}
		for _, k in o._k do
			table.insert(r, set(key .. "." .. k, SETNAMES[k] or string.gsub(k, "_", " "), o[k], x))
		end
		return r
	end
	local function eg(g)
		local kids = { set("eg." .. g, if g == "NP" then "Study all NP" else "Study all P subfamilies", d.endgames[g].all, { long = true }) }
		local fams = d.endgames[g].families
		for _, k in fams._k do
			local f = fams[k]
			local sub = { set(`eg.{g}.{k}`, "Study all " .. f.root, f.all, { long = true }) }
			for _, b in f.bigames._k do
				table.insert(sub, set(`eg.{g}.{k}.{b}`, b, f.bigames[b], { long = true }))
			end
			table.insert(kids, { label = if g == "NP" then `{k} ({f.root})` else k, children = sub })
		end
		return { label = g, children = kids }
	end
	for _, g in d.endgames._k do
		local fams, kids = d.endgames[g].families, {}
		for _, k in fams._k do
			local f = fams[k]
			local fl = if g == "NP" then `{k} ({f.root})` else k
			local sub = { { id = `{g}.{k}.root`, label = f.root .. " (root)", full = `{fl} › {f.root} (root)`, words = { f.root } } }
			for _, b in f.bigames._k do
				table.insert(sub, { id = `{g}.{k}.{b}`, label = b, full = `{fl} › {b}`, words = f.bigames[b] })
			end
			table.insert(kids, { id = `{g}.{k}`, label = fl, full = `{g} › {fl}`, words = f.all, kids = sub })
		end
		table.insert(CTREE, { id = g, label = g, full = g, words = d.endgames[g].all, kids = kids })
	end
	local function index(ns)
		for _, n in ns do
			CIDX[n.id] = n
			if n.kids then
				index(n.kids)
			end
		end
	end
	index(CTREE)
	local tiers = {}
	for _, k in d.lessons._k do
		local n = 0
		for _ in d.lessons[k]._k do
			n += 1
		end
		table.insert(tiers, { label = string.upper(string.sub(k, 1, 1)) .. string.sub(k, 2), desc = n .. " sets", children = sets("lessons", d.lessons[k]) })
	end
	local TREE = { label = "Poople Dojo", boxes = true, children = {
		{ label = "Poople solver", solver = true, desc = "Find every shortest line for a word" },
		{ label = "Practice", desc = "Lessons, drills, openings and endgames", boxes = true, children = {
			{ label = "Lessons", desc = "Novice to master", boxes = true, children = tiers },
			{ label = "Drills", desc = "Roots, bigames and the words around POOP", children = sets("drills", d.drills) },
			{ label = "Openings", desc = "Get out of a hard start", children = sets("openings", d.openings, { opening = true }) },
			{ label = "Endgames", desc = "NP families and P subfamilies", children = { eg("NP"), eg("P") } },
			{ label = "Custom practice", custom = true, wide = true, desc = "Build your own set from families, bigames and a step range" },
		} },
		{ label = "Poople graph", graph = true, desc = "Every word and how they connect" },
	} }

	local function sk(n)
		return if string.sub(n.id, 1, 3) == "eg." then "eg" else n.id
	end
	local function wordsOf(n)
		if not (n.long and dojo().hideLong) then
			return n.words
		end
		local r = {}
		for _, w in n.words do
			if DIST[w] < LONG then
				table.insert(r, w)
			end
		end
		return r
	end
	local function tally(n, ws)
		local st, c = dojo().st[sk(n)] or {}, { g = 0, y = 0, r = 0 }
		for _, w in ws or wordsOf(n) do
			if st[w] and c[st[w]] then
				c[st[w]] += 1
			end
		end
		return c
	end
	local function leaves(n)
		if n.words then
			return 1
		end
		local a = 0
		for _, c in n.children or {} do
			a += leaves(c)
		end
		return a
	end
	local function bar(c, t, width)
		t = math.max(1, t)
		return UI.bar({ { c.g / t, C.green }, { c.y / t, C.yellow }, { c.r / t, C.red } }, width or 300)
	end
	local function legend(k, new)
		local function item(col, text)
			return UI.row({ UI.dot(col), UI.text(text, 14, { color = C.muted }) }, 5)
		end
		return UI.row({ item(C.green, "Complete " .. k.g), item(C.yellow, "Practicing " .. k.y), item(C.red, "Missed " .. k.r), if new then item(C.border, "New " .. new) else nil }, 12)
	end
	local function crumbs()
		local r = {}
		for _, n in P.nav do
			table.insert(r, n.label)
		end
		return table.concat(r, " › ")
	end
	local function node()
		return P.nav[#P.nav]
	end

	-- Custom practice ---------------------------------------------------------------------------------------------
	local function custom()
		local c = dojo().custom
		if type(c) ~= "table" then
			c = {}
			dojo().custom = c
		end
		c.sel = if type(c.sel) == "table" then c.sel else {}
		c.min = math.clamp(tonumber(c.min) or 1, 1, MAXD)
		c.max = math.clamp(tonumber(c.max) or MAXD, c.min, MAXD)
		if c.undo == nil then
			c.undo = true
		end
		return c
	end
	local function cleaves(n, out)
		out = out or {}
		if n.kids then
			for _, k in n.kids do
				cleaves(k, out)
			end
		else
			table.insert(out, n)
		end
		return out
	end
	local function con(n)
		local ls, on = cleaves(n), 0
		for _, l in ls do
			if custom().sel[l.id] then
				on += 1
			end
		end
		return on, #ls
	end
	local function cpool()
		local c, seen, r = custom(), {}, {}
		local ids = {}
		for id, on in c.sel do
			if on and CIDX[id] then
				table.insert(ids, id)
			end
		end
		table.sort(ids)
		for _, id in ids do
			for _, w in CIDX[id].words do
				if not seen[w] and DIST[w] >= c.min and DIST[w] <= c.max then
					seen[w] = true
					table.insert(r, w)
				end
			end
		end
		return r, table.concat(ids, ",") .. `|{c.min}|{c.max}`
	end
	-- The widest fully ticked boxes, used to break the end-of-run score down.
	local function ccats()
		local out = {}
		local function walk(n)
			local on, all = con(n)
			if on == all then
				table.insert(out, n)
			elseif on > 0 then
				for _, k in n.kids do
					walk(k)
				end
			end
		end
		for _, n in CTREE do
			walk(n)
		end
		return out
	end

	-- Runs --------------------------------------------------------------------------------------------------------
	local newWord
	local function saveRun(n)
		if P.run.kind == "all" then
			put("run", P.run, n.id)
		end
	end
	local function startRun(n, kind, fresh)
		local rnd, hl = (n.custom or dojo().rnd[n.id]) and true or false, (n.long and dojo().hideLong) and true or false
		local run = if kind == "all" then dojo().run[n.id] else nil
		if fresh or type(run) ~= "table" or run.rnd ~= rnd or run.hl ~= hl or run.sig ~= n.sig or run.i >= #run.q then
			local st, q = dojo().st[sk(n)] or {}, {}
			for _, w in wordsOf(n) do
				if kind == "all" or st[w] == kind then
					table.insert(q, w)
				end
			end
			if rnd then
				for i = #q, 2, -1 do
					local j = math.random(i)
					q[i], q[j] = q[j], q[i]
				end
			end
			run = { kind = kind, rnd = rnd, hl = hl, sig = n.sig, q = q, i = 0, c = { g = 0, y = 0, r = 0 } }
			if kind == "all" then
				dojo().run[n.id] = run
			end
		end
		if #run.q == 0 then
			P.view = "menu"
			return
		end
		P.set, P.run, P.xp0 = n, run, myXp()
		saveRun(n)
		newWord()
	end
	function newWord()
		A.typed, A.msg = "", ""
		if P.set and P.run.i >= #P.run.q then
			P.view = "summary"
			return
		end
		local start
		if P.set then
			start = P.run.q[P.run.i + 1]
		else
			local u, cur, pool, all = unl(), P.g and P.g.start, {}, {}
			for i, w in Game.sorted do
				if string.sub(u.done, i, i) == "0" then
					table.insert(all, w)
					if w ~= cur then
						table.insert(pool, w)
					end
				end
			end
			if #pool == 0 then
				pool = all
			end
			start = pool[math.random(#pool)]
		end
		P.view = "play"
		P.g = { start = start, path = { start }, done = false, hints = 0, byHint = {}, skipped = false }
	end
	local function finish(skipped)
		local g = P.g
		g.done, g.skipped = true, skipped and true or false
		A.typed, A.msg = "", ""
		if not P.set then
			P.solved += 1
			-- Only a solve with no Hint counts; anything else leaves the word in the pool.
			if not skipped and g.hints == 0 then
				local u, i = unl(), Game.sortedIndex[g.start]
				local done, cycles = string.sub(u.done, 1, i - 1) .. "1" .. string.sub(u.done, i + 1), u.cycles
				g.counted = true
				if not string.find(done, "0", 1, true) then
					done = string.rep("0", #done)
					cycles += 1
					g.gold = true
				end
				dojo().unl = { done = done, cycles = cycles }
				A.send({ t = "unl", path = g.path })
			end
			return
		end
		local best = DIST[g.start]
		local ideal = not skipped and (if g.own then g.own == best - OPEN else #g.path - 1 == best)
		g.grade = if skipped then "r" elseif ideal and g.hints == 0 then "g" else "y"
		local key = sk(P.set)
		dojo().st[key] = dojo().st[key] or {}
		dojo().st[key][g.start] = g.grade
		A.send({ t = "grade", sk = key, word = g.start, g = g.grade })
		if P.set.custom then
			P.run.res = P.run.res or {}
			P.run.res[g.start] = g.grade
		end
		P.run.c[g.grade] += 1
		P.run.i += 1
		saveRun(P.set)
	end
	local function pmove(w)
		local g = P.g
		table.insert(g.path, w)
		A.typed, A.msg = "", ""
		if P.set and P.set.opening and DIST[g.start] > OPEN and DIST[w] <= OPEN then
			g.own = #g.path - 1
			local rest = Rules.pathFrom(G, w)
			for i = 2, #rest do
				table.insert(g.path, rest[i])
			end
			finish()
		elseif w == TARGET then
			finish()
		end
		A.render()
	end

	-- Screens -----------------------------------------------------------------------------------------------------
	local function go(fn)
		return function()
			if fn() ~= false then
				A.render()
			end
		end
	end
	local function back()
		P.confirm = false
		if #P.nav > 1 then
			table.remove(P.nav)
		else
			P = nil
			A.route = "home"
		end
	end
	local function resetBtn(label, words, key, runId)
		return UI.button(if P.confirm then "Tap again to reset" else label, go(function()
			if not P.confirm then
				P.confirm = true
				return
			end
			P.confirm = false
			local st = dojo().st[key] or {}
			for _, w in words do
				st[w] = nil
			end
			dojo().run[runId] = nil
			A.send({ t = "clear", sk = key, words = table.concat(words), run = runId })
		end), { danger = P.confirm, width = 300, height = 36, size = 14 })
	end

	local function pcustom()
		local c, open = custom(), P.copen
		local rows = {}
		local function row(n, depth)
			local on, all = con(n)
			table.insert(rows, UI.new("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 34) }, {
				UI.new("UIPadding", { PaddingLeft = UDim.new(0, depth * 24) }),
				UI.list("h", 8, Enum.HorizontalAlignment.Left, Enum.VerticalAlignment.Center),
				if n.kids then UI.button(if open[n.id] then "▾" else "▸", go(function()
					open[n.id] = not open[n.id]
				end), { width = 28, height = 28 }) else UI.new("Frame", { BackgroundTransparency = 1, Size = UDim2.new(0, 28, 0, 28) }),
				UI.check(on == all, function(v)
					for _, l in cleaves(n) do
						c.sel[l.id] = v or nil
					end
					put("custom", c)
					A.render()
				end, on > 0 and on < all),
				UI.text(n.label, 15, { weight = Enum.FontWeight.SemiBold }),
				UI.text(tostring(#n.words), 14, { color = C.muted }),
			}))
			if n.kids and open[n.id] then
				for _, k in n.kids do
					row(k, depth + 1)
				end
			end
		end
		for _, n in CTREE do
			row(n, 0)
		end
		local pool, sig = cpool()
		local k = tally({ id = "custom" }, pool)
		local seen, run = k.g + k.y + k.r, dojo().run.custom
		local mid = type(run) == "table" and run.sig == sig and run.i > 0 and run.i < #run.q
		local function cstart(fresh)
			return go(function()
				startRun({ id = "custom", label = "Custom practice", custom = true, words = pool, sig = sig, noUndo = not c.undo }, "all", fresh)
			end)
		end
		local function range(key, lo, hi)
			return UI.number(c[key], lo, hi, function(v)
				c[key] = v
				put("custom", c)
				A.render()
			end)
		end
		return {
			UI.title(crumbs(), true),
			UI.sub("Tick the families and bigames to include. A word in several boxes is only added once."),
			UI.card({
				UI.col(rows, 2, 500),
				UI.text(`<b>{#pool}</b> word{if #pool == 1 then "" else "s"} in your set`, 16, { rich = true }),
				UI.field("Fewest steps from POOP", range("min", 1, c.max), 500),
				UI.field("Most steps from POOP", range("max", c.min, MAXD), 500),
				UI.field("Undos allowed", UI.check(c.undo, function(v)
					c.undo = v
					put("custom", c)
					A.render()
				end), 500),
				if #pool > 0 then bar(k, #pool, 500) else nil,
				if #pool > 0 then legend(k, #pool - seen) else nil,
				UI.button(if mid then `Continue ({run.i} / {#run.q})` else "Start", cstart(false), { primary = true, width = 300, disabled = #pool == 0 }),
				if mid then UI.button("Start over", cstart(true), { width = 300 }) else nil,
				if seen > 0 then resetBtn("Reset progress for these words", pool, "custom", "custom") else nil,
				UI.button("‹ Back", go(back), { width = 300 }),
			}, 540),
		}
	end

	local function psetPage(n)
		local ws, k, run = wordsOf(n), tally(n), dojo().run[n.id]
		local seen = k.g + k.y + k.r
		local hl = (n.long and dojo().hideLong) and true or false
		local mid = type(run) == "table" and run.i > 0 and run.i < #run.q and run.rnd == (dojo().rnd[n.id] and true or false) and run.hl == hl
		local hasLong = false
		if n.long then
			for _, w in n.words do
				if DIST[w] >= LONG then
					hasLong = true
					break
				end
			end
		end
		local function start(kind, fresh)
			return go(function()
				P.confirm = false
				startRun(n, kind, fresh)
			end)
		end
		return {
			UI.title(crumbs(), true),
			UI.sub(plural(#ws, "word") .. (if n.opening then ` · get within {OPEN} steps of POOP, then the rest of the line is shown` else "")),
			UI.card({
				bar(k, #ws, 400), legend(k, #ws - seen),
				UI.field("Random order", UI.check(dojo().rnd[n.id] and true or false, function(v)
					dojo().rnd[n.id] = v or nil
					put("rnd", dojo().rnd)
					A.render()
				end), 400),
				if hasLong then UI.field(`Hide {LONG}+ step words`, UI.check(dojo().hideLong and true or false, function(v)
					dojo().hideLong = v
					put("hideLong", v)
					A.render()
				end), 400) else nil,
				UI.button(if mid then `Continue ({run.i} / {#run.q})` else "Start", start("all", false), { primary = true, width = 300 }),
				if mid then UI.button("Start over", start("all", true), { width = 300 }) else nil,
				if k.r > 0 then UI.button(`Review missed ({k.r})`, start("r"), { width = 300 }) else nil,
				if k.y > 0 then UI.button(`Review practicing ({k.y})`, start("y"), { width = 300 }) else nil,
				if seen > 0 then resetBtn("Reset progress for this set", n.words, sk(n), n.id) else nil,
				UI.button("‹ Back", go(back), { width = 300 }),
			}, 460),
			xpLine(),
		}
	end

	local function pmenu()
		local n = node()
		if n.words then
			return psetPage(n)
		elseif n.custom then
			return pcustom()
		end
		local function open(c)
			return go(function()
				if c.graph then
					P.view = "graph"
				elseif c.solver then
					M.openSolver("dojo")
				else
					table.insert(P.nav, c)
				end
			end)
		end
		if n.boxes then
			local boxes = {}
			for i, c in n.children do
				boxes[i] = UI.mbox(c.label, c.desc, open(c), if c.wide then 500 else 240)
			end
			return { UI.title(crumbs(), true), UI.wrap(boxes, 760), xpLine(), UI.button(if n == TREE then "Exit dojo" else "‹ Back", go(back)) }
		end
		local rows = {}
		for i, c in n.children do
			local t = c.words and #wordsOf(c)
			local k = c.words and tally(c)
			rows[i] = UI.new("TextButton", { Text = "", BackgroundColor3 = C.white, Size = UDim2.new(0, 400, 0, 46), AutoButtonColor = true }, {
				UI.corner(9), UI.stroke(),
				UI.new("TextLabel", { BackgroundTransparency = 1, Text = c.label, TextSize = 16, FontFace = UI.font(Enum.FontWeight.SemiBold), TextColor3 = C.text,
					TextXAlignment = Enum.TextXAlignment.Left, Position = UDim2.new(0, 12, 0, 0), Size = UDim2.new(1, -110, 0, if k then 30 else 46), TextTruncate = Enum.TextTruncate.AtEnd }),
				UI.new("TextLabel", { BackgroundTransparency = 1, Text = if k then `{k.g} / {t}` else leaves(c) .. " sets", TextSize = 14, FontFace = UI.font(), TextColor3 = C.muted,
					TextXAlignment = Enum.TextXAlignment.Right, Position = UDim2.new(1, -112, 0, 0), Size = UDim2.new(0, 100, 0, if k then 30 else 46) }),
			})
			if k then
				local b = bar(k, t, 376)
				b.Position = UDim2.new(0, 12, 0, 32)
				b.Parent = rows[i]
			end
			rows[i].Activated:Connect(open(c))
		end
		table.insert(rows, UI.button("‹ Back", go(back), { width = 300 }))
		return { UI.title(crumbs(), true), UI.sub("Green words out of total"), UI.card(rows, 440), xpLine() }
	end

	local function pplay()
		local g, s = P.g, P.set
		local last, n, best = g.path[#g.path], #g.path - 1, DIST[g.start]
		local sub
		if s then
			sub = `{s.label} · {if g.done then P.run.i else P.run.i + 1} / {#P.run.q}{if P.run.kind == "all" then "" else " · review"}`
		else
			local u, N = unl(), #Game.sorted
			sub = `Unlimited · {N - u.left} / {N} words{if u.cycles > 0 then ` · completed {u.cycles}×` else ""}`
		end
		local res, extra, dot
		if g.done and not s then
			res = `Solved in {n}{if g.hints > 0 then " with " .. plural(g.hints, "hint") else ""} · {if n == best then "that is the shortest path!" else `shortest is {best}: {join(Rules.pathFrom(G, g.start))}`}`
			extra = if g.gold then "Every word solved! Your name is now golden." elseif g.counted then nil else "Hint used, so this word will come back."
		elseif g.done then
			local line = Rules.pathFrom(G, g.start)
			local why
			if g.skipped then
				why = `skipped · shortest is {best}: {join(line)}`
			elseif g.own then
				why = if g.own == best - OPEN then `out of the opening in {g.own}, the fewest possible`
					else `out of the opening in {g.own}, fewest is {best - OPEN}: {join(table.move(line, 1, best - OPEN + 1, 1, {}))}`
			else
				why = if n == best then `shortest path ({n})` else `took {n}, shortest is {best}: {join(line)}`
			end
			res, dot = `{GRADE[g.grade]} · {why}{if not g.skipped and g.hints > 0 then " · Hint used" else ""}`, GCOL[g.grade]
		end
		local out = {
			UI.text(g.start .. " → POOP", 30, { weight = Enum.FontWeight.ExtraBold }),
			UI.text(sub, 15, { color = C.muted, width = 560 }),
			UI.row({
				UI.button("↶ Undo", go(function()
					if g.done or #g.path < 2 or (s and s.noUndo) then
						return false
					end
					table.remove(g.path)
					A.typed = ""
					if g.byHint[#g.byHint] == #g.path then
						table.remove(g.byHint)
						g.hints -= 1
					end
					return true
				end), { disabled = g.done or n == 0 or (s and s.noUndo) or false, width = 110 }),
				UI.button("Hint", function()
					if not g.done then
						g.hints += 1
						table.insert(g.byHint, #g.path)
						pmove(G.next[last])
					end
				end, { disabled = g.done, width = 110 }),
				UI.button("Skip", go(function()
					if g.done then
						return false
					end
					if s then
						finish(true)
					else
						newWord()
					end
					return true
				end), { disabled = g.done, width = 110 }),
			}),
			A.board(g.path, not g.done),
			A.msgLabel(),
			if A.hintOn and not g.done then UI.text(`{DIST[last]} to go: {join(table.move(Rules.pathFrom(G, last), 2, DIST[last] + 1, 1, {}))}`, 14, { color = C.muted, width = 560 }) else nil,
			if res then UI.row({ if dot then UI.dot(dot) else nil, UI.text(res, 16, { weight = Enum.FontWeight.SemiBold, width = 540 }) }, 8) else nil,
			if extra then UI.text(extra, 14, { color = if g.gold then C.gold else C.muted, weight = if g.gold then Enum.FontWeight.Bold else nil, width = 540 }) else nil,
			if g.done then UI.button("Next word (Enter)", go(newWord), { primary = true }) else nil,
			if not g.done then A.keyboard() else nil,
			UI.spacer(6),
			UI.button(if s then "‹ Back to set" elseif P.lobby then "‹ Back to lobby" elseif P.home then "‹ Home" else "‹ Back to dojo", go(function()
				if P.home or P.lobby then
					P = nil
					A.route = if A.S then "play" else "home"
				else
					P.view = "menu"
				end
				A.typed, A.msg = "", ""
			end), { height = 36, size = 14 }),
		}
		return out
	end

	local function psummary()
		local c, s, total = P.run.c, P.set, #P.run.q
		local rows = {}
		if s.custom then
			for _, n in ccats() do
				local k, t = { g = 0, y = 0, r = 0 }, 0
				for _, w in n.words do
					local r = P.run.res and P.run.res[w]
					if r then
						k[r] += 1
						t += 1
					end
				end
				if t > 0 then
					table.insert(rows, UI.row({ UI.text(n.full, 14, { weight = Enum.FontWeight.SemiBold, width = 200, align = Enum.TextXAlignment.Left }), UI.text(`{k.g} / {t}`, 14, { color = C.muted, width = 60 }), bar(k, t, 120) }))
				end
			end
		end
		local kind = if P.run.kind == "all" then "set" else "review"
		return {
			UI.title(s.label, true),
			UI.sub(`{if kind == "set" then "Set finished" else "Review finished"} · {plural(total, "word")}`),
			UI.card({
				bar(c, total, 400), legend(c),
				if #rows > 0 then UI.col(rows, 6) else nil,
				if s.custom then UI.hint("Custom practice does not earn Dojo XP.") else UI.text(`<b>+{math.floor((myXp() - P.xp0) * 100 + 0.5) / 100} XP</b> from this {kind}`, 16, { rich = true }),
				if s.custom then nil else xpLine(),
				UI.button("Go again (Enter)", go(function()
					startRun(s, P.run.kind, true)
				end), { primary = true, width = 300 }),
				UI.button("‹ Back to set", go(function()
					P.view = "menu"
				end), { width = 300 }),
			}, 460),
		}
	end

	-- Solver: every shortest line from a word to POOP, and every word by distance.
	local byDist
	local function solverResult(w)
		w = string.upper(w)
		if #w < 4 then
			return { UI.hint("Type a 4-letter word.") }
		elseif not G.words[w] then
			return { UI.hint(w .. " is not in the word list.") }
		elseif w == TARGET then
			return { UI.hint("That is already POOP.") }
		elseif not DIST[w] then
			return { UI.hint(w .. " cannot reach POOP.") }
		end
		local r, dd = Rules.lines(G, w, SOLVER_MAX), DIST[w]
		local out = { UI.text(`<b>{plural(dd, "word")}</b> · {plural(r.total, "shortest line")}{if r.total > #r.out then ` (showing the first {#r.out})` else ""}`, 16, { rich = true }) }
		for _, l in r.out do
			table.insert(out, UI.text(join(l), 15, { weight = Enum.FontWeight.SemiBold, width = 700 }))
		end
		return out
	end
	local function solver()
		if not byDist then
			byDist = {}
			for _, w in Game.words do
				local k = DIST[w] or -1
				if w ~= TARGET then
					byDist[k] = byDist[k] or {}
					table.insert(byDist[k], w)
				end
			end
		end
		local box = UI.input(M.q or "", "WORD", 160, { size = 22 })
		local res = UI.col(solverResult(M.q or ""), 6, 720)
		box:GetPropertyChangedSignal("Text"):Connect(function()
			local t = string.sub(string.upper((string.gsub(box.Text, "[^%a]", ""))), 1, 4)
			if t ~= box.Text then
				box.Text = t
				return
			end
			M.q = t
			for _, ch in res:GetChildren() do
				if ch:IsA("GuiObject") then
					ch:Destroy()
				end
			end
			for i, o in solverResult(t) do
				o.LayoutOrder = i
				o.Parent = res
			end
		end)
		local out = {
			UI.title("Poople solver", true),
			UI.sub("Type a word to see every shortest line from it to POOP."),
			box, res, UI.spacer(8),
			UI.text("Every word by steps from POOP", 18, { weight = Enum.FontWeight.Bold }),
		}
		for k = 1, MAXD + 4 do
			if byDist[k] then
				table.sort(byDist[k])
				table.insert(out, UI.text(`{plural(k, "step")} ({#byDist[k]})`, 15, { weight = Enum.FontWeight.Bold }))
				table.insert(out, UI.text(table.concat(byDist[k], "  "), 14, { color = C.muted, width = 720 }))
			end
		end
		if byDist[-1] then
			table.sort(byDist[-1])
			table.insert(out, UI.text(`Cannot reach POOP ({#byDist[-1]})`, 15, { weight = Enum.FontWeight.Bold }))
			table.insert(out, UI.text(table.concat(byDist[-1], "  "), 14, { color = C.muted, width = 720 }))
		end
		table.insert(out, UI.button(if M.solverFrom == "dojo" then "‹ Back to dojo" else "‹ Home", go(function()
			A.route = if M.solverFrom == "dojo" then "dojo" else "home"
		end)))
		return out
	end

	-- Daily Poople: one start word per US Central day, the same for everyone.
	local function today()
		return Daily.dayNo(math.floor(workspace:GetServerTimeNow()))
	end
	local function dstore()
		return A.data.daily
	end
	local function saveDaily()
		put("daily", dstore())
	end
	local function daily()
		local s = dstore()
		local path = s.path
		local last, n, best, done = path[#path], #path - 1, DIST[D.start], s.done
		local streak = if (s.last or -9) >= today() - 1 then s.streak or 0 else 0
		return {
			UI.text(D.start .. " → POOP", 30, { weight = Enum.FontWeight.ExtraBold }),
			UI.text(`Daily Poople #{D.n} · streak {streak}{if s.max then ` · best {s.max}` else ""}`, 15, { color = C.muted }),
			if done then nil else UI.button("↶ Undo", go(function()
				if #path < 2 then
					return false
				end
				table.remove(path)
				A.typed = ""
				saveDaily()
				return true
			end), { disabled = n == 0, width = 110 }),
			A.board(path, not done),
			A.msgLabel(),
			if A.hintOn and not done then UI.text(`{DIST[last]} to go: {join(table.move(Rules.pathFrom(G, last), 2, DIST[last] + 1, 1, {}))}`, 14, { color = C.muted, width = 560 }) else nil,
			if done then UI.text(`Solved in {n} · {if n == best then "that is the shortest path!" else `shortest is {best}: {join(Rules.pathFrom(G, D.start))}`}`, 16, { weight = Enum.FontWeight.SemiBold, width = 560 }) else nil,
			if done then UI.text("A new word arrives at midnight US Central.", 14, { color = C.muted }) else nil,
			if done then UI.button("See every shortest line", go(function()
				M.openSolver("home", D.start)
			end)) else nil,
			if done then UI.button("Play with friends", go(function()
				D = nil
				A.route = "play"
			end)) else nil,
			if not done then A.keyboard() else nil,
			UI.spacer(6),
			UI.button("‹ Home", go(function()
				D = nil
				A.route = "home"
				A.typed, A.msg = "", ""
			end), { height = 36, size = 14 }),
		}
	end

	-- Entry points ------------------------------------------------------------------------------------------------
	function M.openDojo()
		P = P and not P.home and not P.lobby and P or { nav = { TREE }, view = "menu", solved = 0, copen = {} }
		D = nil
		A.route = "dojo"
	end
	function M.openUnlimited(lobby)
		P = { nav = { TREE }, view = "menu", solved = 0, copen = {}, home = not lobby, lobby = lobby }
		D = nil
		newWord()
		if not lobby then
			A.route = "unl"
		end
	end
	function M.closeLobbyGame()
		if P and P.lobby then
			P = nil
			A.typed, A.msg = "", ""
		end
	end
	function M.inLobbyGame()
		return (P and P.lobby) and true or false
	end
	function M.lobbyGame()
		return if P and P.lobby then pplay() else nil
	end
	function M.openDaily()
		local n = today()
		local start, s = Game.dailyWord(n), dstore()
		if s.day ~= n or type(s.path) ~= "table" or s.path[1] ~= start then
			s.day, s.path, s.done = n, { start }, false
			saveDaily()
		end
		D = { n = n, start = start }
		A.typed, A.msg = "", ""
		A.route = "daily"
	end
	function M.openSolver(from, w)
		M.solverFrom, M.q = from, w or ""
		A.route = "solve"
	end
	function M.active()
		return (A.route == "dojo" or A.route == "unl" or A.route == "daily" or (P and P.lobby)) and true or false
	end
	function M.graphOpen()
		return A.route == "dojo" and P and P.view == "graph"
	end
	function M.closeGraph()
		P.view = "menu"
	end

	function M.view()
		if A.route == "solve" then
			return solver()
		elseif A.route == "daily" then
			return daily()
		elseif P.view == "play" then
			return pplay()
		elseif P.view == "summary" then
			return psummary()
		end
		return pmenu()
	end

	-- Typing for whichever practice screen is showing. Returns true if the key was used.
	function M.key(k)
		local path, done, move
		if A.route == "daily" and D then
			local s = dstore()
			if s.done then
				return true
			end
			if s.day ~= today() then
				M.openDaily()
				A.render()
				return true
			end
			path = s.path
			move = function(w)
				table.insert(path, w)
				if w == TARGET then
					s.done = true
					s.streak = if s.last == D.n - 1 then (s.streak or 0) + 1 else 1
					s.last = D.n
					s.max = math.max(s.max or 0, s.streak)
					s.played = (s.played or 0) + 1
				end
				A.typed, A.msg = "", ""
				saveDaily()
				A.render()
			end
		elseif P and P.view == "summary" then
			if k == "Enter" then
				startRun(P.set, P.run.kind, true)
				A.render()
			end
			return true
		elseif P and P.view == "play" then
			if P.g.done then
				if k == "Enter" then
					newWord()
					A.render()
				end
				return true
			end
			path, move = P.g.path, pmove
		else
			return false
		end
		if k == "Enter" then
			local bad = Rules.problem(G, path[#path], A.typed)
			if bad then
				A.flash(bad)
			else
				move(A.typed)
			end
		elseif k == "Backspace" then
			A.typed = string.sub(A.typed, 1, -2)
			A.render()
		elseif #k == 1 and #A.typed < 4 then
			A.typed ..= k
			A.render()
		end
		return true
	end

	return M
end

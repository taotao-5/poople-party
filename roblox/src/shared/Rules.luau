--!strict
-- Poople rules: the word graph, distances to POOP and move checks.
-- Mirrors the BFS in server.js and public/client.js; keep the three in step (tests/vectors.json checks them).
local Rules = {}
Rules.TARGET = "POOP"

local A = string.byte("A")

export type Graph = {
	words: { [string]: boolean },
	list: { string },
	dist: { [string]: number },
	next: { [string]: string },
	starts: { string },
}

local function eachNeighbor(x: string, fn: (string) -> ())
	for i = 1, 4 do
		local pre, post, cur = string.sub(x, 1, i - 1), string.sub(x, i + 1), string.byte(x, i)
		for c = A, A + 25 do
			if c ~= cur then
				fn(pre .. string.char(c) .. post)
			end
		end
	end
end

function Rules.build(list: { string }): Graph
	local words: { [string]: boolean } = {}
	for _, w in list do
		words[w] = true
	end
	words[Rules.TARGET] = true
	local dist, nxt, q = { [Rules.TARGET] = 0 }, {}, { Rules.TARGET }
	local h = 1
	while h <= #q do
		local x = q[h]
		h += 1
		eachNeighbor(x, function(y)
			if words[y] and dist[y] == nil then
				dist[y] = dist[x] + 1
				nxt[y] = x
				table.insert(q, y)
			end
		end)
	end
	local starts = {}
	for _, w in q do
		if dist[w] >= 2 then
			table.insert(starts, w)
		end
	end
	return { words = words, list = list, dist = dist, next = nxt, starts = starts }
end

function Rules.oneLetterApart(a: string, b: string): boolean
	local d = 0
	for i = 1, 4 do
		if string.byte(a, i) ~= string.byte(b, i) then
			d += 1
		end
	end
	return d == 1
end

-- nil when `w` is a legal move after `last`, otherwise the message shown to the player.
function Rules.problem(g: Graph, last: string, w: string): string?
	if #w < 4 then
		return "Not enough letters"
	end
	if not string.match(w, "^[A-Z][A-Z][A-Z][A-Z]$") then
		return "Enter a 4-letter word"
	end
	if not Rules.oneLetterApart(w, last) then
		return "Change exactly one letter"
	end
	if not g.words[w] then
		return "Not in word list"
	end
	return nil
end

function Rules.neighbors(g: Graph, w: string): { string }
	local r = {}
	eachNeighbor(w, function(y)
		if g.words[y] then
			table.insert(r, y)
		end
	end)
	return r
end

-- Neighbours one step nearer POOP, in alphabetical-by-position order (same order as the website).
function Rules.closer(g: Graph, w: string): { string }
	local r, d = {}, g.dist[w]
	if d == nil then
		return r
	end
	eachNeighbor(w, function(y)
		if g.dist[y] == d - 1 then
			table.insert(r, y)
		end
	end)
	return r
end

function Rules.pathFrom(g: Graph, w: string): { string }
	local p = { w }
	while p[#p] ~= Rules.TARGET do
		table.insert(p, g.next[p[#p]])
	end
	return p
end

-- Every shortest line from `w` to POOP, capped at `max` lines; `total` is the uncapped count.
function Rules.lines(g: Graph, w: string, max: number): { total: number, out: { { string } } }
	local n: { [string]: number } = { [Rules.TARGET] = 1 }
	local function count(x: string): number
		if n[x] == nil then
			local s = 0
			for _, y in Rules.closer(g, x) do
				s += count(y)
			end
			n[x] = s
		end
		return n[x]
	end
	local out = {}
	local function walk(x: string, pre: { string })
		if #out >= max then
			return
		end
		if x == Rules.TARGET then
			table.insert(out, pre)
			return
		end
		local cs = Rules.closer(g, x)
		table.sort(cs)
		for _, y in cs do
			local p = table.clone(pre)
			table.insert(p, y)
			walk(y, p)
		end
	end
	walk(w, { w })
	return { total = count(w), out = out }
end

return Rules

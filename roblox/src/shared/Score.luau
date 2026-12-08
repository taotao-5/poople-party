--!strict
-- Leaderboard scoring. Mirrors public/score.js; keep the two in step (tests/vectors.json checks them).
local Score = {}
Score.XP_MAX = 1000
local FAST = 0.5 -- words per second that earns the whole speed share

local function round(x: number): number
	return math.floor(x + 0.5)
end

-- `sets` maps a set key ("lessons.distance_5", "eg", ...) to its words.
function Score.xpTable(sets: { [string]: { string } }, dist: { [string]: number })
	local total = 0
	for _, ws in sets do
		for _, x in ws do
			total += dist[x] or 0
		end
	end
	return { sets = sets, total = total, dist = dist }
end

function Score.dojoXp(T, st): number
	local got = 0
	if type(st) == "table" then
		for k, ws in T.sets do
			local s = st[k]
			if type(s) == "table" then
				for _, x in ws do
					local w = T.dist[x] or 0
					if s[x] == "g" then
						got += w
					elseif s[x] == "y" then
						got += w / 2
					end
				end
			end
		end
	end
	return if T.total > 0 then round(got / T.total * Score.XP_MAX * 100) / 100 else 0
end

-- `done` is a string of 0/1, one per start word in alphabetical order; `cycles` counts full passes.
function Score.unlimited(u, n: number)
	local done = string.rep("0", n)
	if type(u) == "table" and type(u.done) == "string" and #u.done == n and not string.find(u.done, "[^01]") then
		done = u.done
	end
	local cycles = 0
	if type(u) == "table" and type(u.cycles) == "number" and u.cycles > 0 and u.cycles % 1 == 0 then
		cycles = math.min(u.cycles, 100000)
	end
	local _, c = string.gsub(done, "1", "1")
	return { done = done, cycles = cycles, left = n - c, total = cycles * n + c }
end

-- Party score, 1 to 1000: 35% win rate, 25% rounds solved, 20% shortest-path rate, 20% speed.
function Score.party(s): number
	if type(s) ~= "table" or not ((s.games or 0) > 0) then
		return 0
	end
	local function r(a: number, b: number): number
		return if b > 0 then math.clamp(a / b, 0, 1) else 0
	end
	local words, secs = s.words or 0, (s.ms or 0) / 1000
	local speed = if secs > 0 then r(words / secs, FAST) else 0
	local v = 0.35 * r(s.wins or 0, s.games) + 0.25 * r(s.solved or 0, s.rounds or 0) + 0.2 * r(words - (s.pover or 0), words) + 0.2 * speed
	return math.max(1, round(1000 * v))
end

return Score

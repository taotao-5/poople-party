--!strict
-- Daily Poople: one start word per US Central day, the same on the website and on Roblox.
-- Mirrors dayNo/dailyWord in public/client.js. `pool` is the website's pool, so both pick the same word.
local Daily = {}
local DAY0 = 1796688000 -- 2026-12-08 00:00 UTC

-- Day of month of the nth Sunday (n >= 1) of a month.
local function nthSunday(y: number, m: number, n: number): number
	local wd = tonumber(os.date("!%w", os.time({ year = y, month = m, day = 1, hour = 12 }))) :: number
	return 1 + (7 - wd) % 7 + 7 * (n - 1)
end

-- Seconds to add to UTC for US Central time (daylight time from the 2nd Sunday of March to the 1st Sunday of November).
function Daily.offset(t: number): number
	local y = tonumber(os.date("!%Y", t)) :: number
	local from = os.time({ year = y, month = 3, day = nthSunday(y, 3, 2), hour = 8 }) -- 2:00 CST
	local to = os.time({ year = y, month = 11, day = nthSunday(y, 11, 1), hour = 7 }) -- 2:00 CDT
	return if t >= from and t < to then -5 * 3600 else -6 * 3600
end

function Daily.dayNo(t: number): number
	return math.floor((t + Daily.offset(t) - DAY0) / 86400) + 1
end

local function gcd(a: number, b: number): number
	while b ~= 0 do
		a, b = b, a % b
	end
	return a
end

-- `allowed` lets a build with a shorter word list step past a word it does not have.
function Daily.word(pool: { string }, n: number, allowed: ((string) -> boolean)?): string
	local k = 7919
	while gcd(k, #pool) ~= 1 do
		k += 1
	end
	local i = (n * k + 1234) % #pool
	for _ = 1, #pool do
		local w = pool[i + 1]
		if not allowed or allowed(w) then
			return w
		end
		i = (i + 1) % #pool
	end
	return pool[1]
end

return Daily

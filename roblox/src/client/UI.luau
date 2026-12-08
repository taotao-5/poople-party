--!nonstrict
-- Small helpers for building the flat interface. Colours and sizes follow the website's stylesheet.
local UI = {}

UI.C = {
	bg = Color3.fromHex("fcfcfd"), text = Color3.fromHex("111111"), muted = Color3.fromHex("4b4b4b"), border = Color3.fromHex("e3e3e6"),
	tile = Color3.fromHex("f2f2f2"), brown = Color3.fromHex("7a4524"), brownDark = Color3.fromHex("5f3319"), grey = Color3.fromHex("a3a3a8"),
	white = Color3.new(1, 1, 1), green = Color3.fromHex("3cb44b"), yellow = Color3.fromHex("e0b800"), red = Color3.fromHex("d9483b"),
	gold = Color3.fromHex("c8960c"), danger = Color3.fromHex("b3261e"), pill = Color3.fromHex("e7f5e9"),
}
local C = UI.C
local FAMILY = "rbxasset://fonts/families/BuilderSans.json"
UI.font = function(weight)
	return Font.new(FAMILY, weight or Enum.FontWeight.Regular)
end

-- new("Frame", { props }, { children }): children may contain nils (skipped).
function UI.new(class, props, children)
	local o = Instance.new(class)
	for k, v in props or {} do
		if k ~= "Parent" then
			o[k] = v
		end
	end
	if children then
		for i = 1, table.maxn(children) do
			local c = children[i]
			if c then
				c.LayoutOrder = if c:IsA("GuiObject") and c.LayoutOrder == 0 then i else (if c:IsA("GuiObject") then c.LayoutOrder else 0)
				c.Parent = o
			end
		end
	end
	if props and props.Parent then
		o.Parent = props.Parent
	end
	return o
end
local new = UI.new

function UI.corner(r)
	return new("UICorner", { CornerRadius = UDim.new(0, r or 8) })
end
function UI.stroke(color, t)
	return new("UIStroke", { Color = color or C.border, Thickness = t or 1.5, ApplyStrokeMode = Enum.ApplyStrokeMode.Border })
end
function UI.pad(x, y)
	return new("UIPadding", { PaddingLeft = UDim.new(0, x), PaddingRight = UDim.new(0, x), PaddingTop = UDim.new(0, y or x), PaddingBottom = UDim.new(0, y or x) })
end
function UI.list(dir, gap, align, valign)
	return new("UIListLayout", {
		FillDirection = if dir == "h" then Enum.FillDirection.Horizontal else Enum.FillDirection.Vertical,
		Padding = UDim.new(0, gap or 8), SortOrder = Enum.SortOrder.LayoutOrder,
		HorizontalAlignment = align or Enum.HorizontalAlignment.Center, VerticalAlignment = valign or Enum.VerticalAlignment.Top,
	})
end

-- A transparent container that sizes itself around its children.
function UI.box(dir, gap, children, props)
	local f = new("Frame", { BackgroundTransparency = 1, AutomaticSize = Enum.AutomaticSize.XY, Size = UDim2.new() })
	for k, v in props or {} do
		f[k] = v
	end
	UI.list(dir, gap, props and props._h, if dir == "h" then Enum.VerticalAlignment.Center else nil).Parent = f
	for i = 1, table.maxn(children) do
		local c = children[i]
		if c then
			if c:IsA("GuiObject") then
				c.LayoutOrder = i
			end
			c.Parent = f
		end
	end
	return f
end
-- Children flow left to right and wrap onto new lines, centred.
function UI.wrap(children, width, gap)
	local f = new("Frame", { BackgroundTransparency = 1, AutomaticSize = Enum.AutomaticSize.Y, Size = UDim2.new(0, width, 0, 0) })
	local l = UI.list("h", gap or 14)
	l.Wraps = true
	l.Parent = f
	for i = 1, table.maxn(children) do
		local c = children[i]
		if c then
			c.LayoutOrder = i
			c.Parent = f
		end
	end
	return f
end
function UI.row(children, gap)
	return UI.box("h", gap or 8, children)
end
function UI.col(children, gap, width)
	local f = UI.box("v", gap or 8, children)
	if width then
		f.AutomaticSize = Enum.AutomaticSize.Y
		f.Size = UDim2.new(0, width, 0, 0)
	end
	return f
end

function UI.text(str, size, opts)
	opts = opts or {}
	local l = new("TextLabel", {
		BackgroundTransparency = 1, Text = str, TextSize = size or 16, TextColor3 = opts.color or C.text, FontFace = UI.font(opts.weight),
		AutomaticSize = if opts.width then Enum.AutomaticSize.Y else Enum.AutomaticSize.XY, Size = UDim2.new(0, opts.width or 0, 0, 0),
		TextWrapped = opts.width ~= nil, RichText = opts.rich or false, TextXAlignment = opts.align or Enum.TextXAlignment.Center,
	})
	return l
end
function UI.title(str, small)
	return UI.text(str, if small then 30 else 54, { weight = Enum.FontWeight.ExtraBold, width = 760 })
end
function UI.sub(str, width)
	return UI.text(str, 16, { color = C.muted, width = width or 620 })
end
function UI.hint(str, width)
	return UI.text(str, 14, { color = C.muted, width = width })
end
function UI.spacer(h)
	return new("Frame", { BackgroundTransparency = 1, Size = UDim2.new(0, 1, 0, h) })
end

-- opts: primary, danger, disabled, width, height, size
function UI.button(label, onClick, opts)
	opts = opts or {}
	local bg = if opts.primary then C.brown elseif opts.danger then C.danger else C.white
	local b = new("TextButton", {
		Text = label, TextSize = opts.size or 16, FontFace = UI.font(if opts.primary or opts.bold then Enum.FontWeight.Bold else Enum.FontWeight.SemiBold),
		TextColor3 = if opts.primary or opts.danger then C.white else C.text, BackgroundColor3 = bg, AutoButtonColor = not opts.disabled,
		Size = UDim2.new(0, opts.width or 0, 0, opts.height or 42), AutomaticSize = if opts.width then Enum.AutomaticSize.None else Enum.AutomaticSize.X,
		Active = not opts.disabled, BackgroundTransparency = if opts.disabled then 0.5 else 0, TextTransparency = if opts.disabled then 0.55 else 0,
	}, { UI.corner(9), if opts.primary or opts.danger then nil else UI.stroke(), if opts.width then nil else UI.pad(18, 0) })
	if onClick and not opts.disabled then
		b.Activated:Connect(onClick)
	end
	return b
end

-- Large menu box: bold label with a description under it.
function UI.mbox(label, desc, onClick, width)
	local b = new("TextButton", { Text = "", BackgroundColor3 = C.white, Size = UDim2.new(0, width or 240, 0, 132), AutoButtonColor = true }, {
		UI.corner(14), UI.stroke(C.border, 2), UI.pad(14),
		UI.list("v", 8, nil, Enum.VerticalAlignment.Center),
		UI.text(label, 22, { weight = Enum.FontWeight.ExtraBold, width = (width or 240) - 28 }),
		UI.text(desc, 14, { color = C.muted, width = (width or 240) - 28 }),
	})
	b.Activated:Connect(onClick)
	return b
end

function UI.card(children, width)
	return new("Frame", { BackgroundColor3 = C.white, AutomaticSize = Enum.AutomaticSize.Y, Size = UDim2.new(0, width or 460, 0, 0) }, {
		UI.corner(14), UI.stroke(), UI.pad(18), UI.list("v", 10), table.unpack(children, 1, table.maxn(children)),
	})
end

-- One word as four tiles. opts: small, input (shows the cursor), size
function UI.tiles(word, opts)
	opts = opts or {}
	local s = opts.size or (if opts.small then 30 else 56)
	local kids = {}
	for i = 1, 4 do
		local ch = string.sub(word, i, i)
		local hit = ch ~= "" and not opts.input and ch == string.sub("POOP", i, i)
		local cursor = opts.input and i == #word + 1
		kids[i] = new("TextLabel", {
			Text = ch, TextSize = math.floor(s * 0.47), FontFace = UI.font(Enum.FontWeight.ExtraBold), Size = UDim2.new(0, s, 0, s),
			TextColor3 = if hit then C.white else C.text, BackgroundColor3 = if hit then C.brown elseif ch ~= "" and not opts.input then C.tile else C.white,
		}, { UI.corner(if s < 40 then 5 else 9), UI.stroke(if hit then Color3.fromHex("8a5230") elseif cursor then Color3.fromHex("999999") else C.border, if s < 40 then 1.5 else 2) })
	end
	return UI.box("h", if s < 40 then 4 else 6, kids)
end
function UI.board(path, opts)
	local rows = {}
	for i, w in path do
		rows[i] = UI.tiles(w, opts)
	end
	return UI.box("v", if opts and opts.small then 4 else 6, rows)
end

-- Progress bar: parts = { {fraction, color}, ... }
function UI.bar(parts, width)
	local kids, x = {}, 0
	for _, p in parts do
		if p[1] > 0 then
			table.insert(kids, new("Frame", { BackgroundColor3 = p[2], BorderSizePixel = 0, Position = UDim2.new(x, 0, 0, 0), Size = UDim2.new(p[1], 0, 1, 0) }))
			x += p[1]
		end
	end
	local f = new("Frame", { BackgroundColor3 = C.tile, Size = UDim2.new(0, width or 300, 0, 8), ClipsDescendants = true, BorderSizePixel = 0 }, { UI.corner(4) })
	for _, k in kids do
		k.Parent = f
	end
	return f
end
function UI.dot(color)
	return new("Frame", { BackgroundColor3 = color or C.border, Size = UDim2.new(0, 10, 0, 10) }, { UI.corner(5) })
end
function UI.pill(str, on)
	return new("TextLabel", { Text = str, TextSize = 13, FontFace = UI.font(Enum.FontWeight.SemiBold), TextColor3 = if on then Color3.fromHex("1e7a34") else C.muted,
		BackgroundColor3 = if on then C.pill else C.tile, AutomaticSize = Enum.AutomaticSize.X, Size = UDim2.new(0, 0, 0, 24) }, { UI.corner(12), UI.pad(10, 0) })
end

function UI.input(value, placeholder, width, opts)
	opts = opts or {}
	return new("TextBox", {
		Text = value or "", PlaceholderText = placeholder or "", TextSize = opts.size or 18, FontFace = UI.font(Enum.FontWeight.SemiBold), TextColor3 = C.text,
		PlaceholderColor3 = C.grey, BackgroundColor3 = C.white, Size = UDim2.new(0, width or 200, 0, opts.height or 42), ClearTextOnFocus = false,
	}, { UI.corner(9), UI.stroke() })
end

-- A settings row: label on the left, control on the right.
function UI.field(label, control, width)
	local f = new("Frame", { BackgroundTransparency = 1, Size = UDim2.new(0, width or 400, 0, 44) }, {
		new("TextLabel", { BackgroundTransparency = 1, Text = label, TextSize = 16, FontFace = UI.font(Enum.FontWeight.SemiBold), TextColor3 = C.text,
			TextXAlignment = Enum.TextXAlignment.Left, Size = UDim2.new(0.6, 0, 1, 0) }),
	})
	control.AnchorPoint = Vector2.new(1, 0.5)
	control.Position = UDim2.new(1, 0, 0.5, 0)
	control.Parent = f
	return f
end
-- some: partly ticked (shown as a dash)
function UI.check(on, onChange, some)
	local b = new("TextButton", { Text = if on then "✓" elseif some then "–" else "", TextSize = 18, FontFace = UI.font(Enum.FontWeight.Bold), TextColor3 = if on then C.white else C.brown,
		BackgroundColor3 = if on then C.brown else C.white, Size = UDim2.new(0, 28, 0, 28) }, { UI.corner(6), UI.stroke(if on then C.brown else C.grey) })
	b.Activated:Connect(function()
		onChange(not on)
	end)
	return b
end
-- Number with − and + buttons and a box to type in.
function UI.number(value, lo, hi, onChange)
	local box = UI.input(tostring(value), "", 64, { height = 36 })
	local function set(v)
		v = tonumber(v)
		if v then
			onChange(math.clamp(math.floor(v), lo, hi))
		else
			box.Text = tostring(value)
		end
	end
	box.FocusLost:Connect(function()
		if box.Text ~= tostring(value) then
			set(box.Text)
		end
	end)
	return UI.row({
		UI.button("−", function() set(value - 1) end, { width = 36, height = 36, disabled = value <= lo }),
		box,
		UI.button("+", function() set(value + 1) end, { width = 36, height = 36, disabled = value >= hi }),
	}, 4)
end

return UI

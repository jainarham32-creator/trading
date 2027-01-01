// api/_themes.js — business themes for the Catalyst read (used by api/catalyst.js; the underscore stops Vercel
// from exposing this file as its own endpoint).
//
// WHY THIS EXISTS: NSE's own industry field is far too coarse to say what moves a stock ("Power" holds solar-module
// makers and coal-fired utilities; "Capital Goods" holds defence PSUs and pump makers). So each stock is mapped to one or two
// BUSINESS THEMES (by company name, a few symbol overrides, its own headlines, and the NSE industry as a last resort), and
// each theme carries
//   queries : Google News searches for the things that actually move that business (China prices, USFDA actions, RBI policy,
//             crude, defence approvals…) — searched across India AND the world, not just the company's own name;
//   rules   : [regex on the headline, effect ('tailwind' | 'headwind' | 'mixed'), kind, one-line "why it matters"].
// The FIRST rule that matches a headline decides what it means, so specific rules come before general ones.
// This is a rule-based reading aid, not analysis (no LLM in this project): the "why" is a template for that kind of event,
// and the headline itself is always shown next to it so it can be checked.

// Headlines come in any case, and an alternation group must begin at a word boundary (so "ban" cannot match inside "Banks",
// "cut" inside "execute", "us" inside "focus"). Groups that start with a non-letter, lookaheads and (?: ) groups are left alone.
const r = (re, effect, kind, why) => ({ re: new RegExp(re.source.replace(/(^|[^\\])\((?=[a-z])/gi, '$1\\b('), 'i'), effect, kind, why });

const KINDS = {
  policy: 'Policy', trade: 'Trade / tariffs', china: 'China', demand: 'Demand', prices: 'Prices / costs', orders: 'Orders / capex',
  rates: 'Rates / liquidity', regulatory: 'Regulatory', supply: 'Supply', geopolitics: 'Geopolitics', weather: 'Monsoon / weather',
  currency: 'Currency', competition: 'Competition', execution: 'Execution', credit: 'Asset quality',
};

// Trade rules shared by export- or import-exposed businesses. The US-tariff rules name India; the free-trade-agreement rule also
// needs a word from the business itself (`kw`), otherwise every FTA story would show up on every stock.
function generic(kw) {
  return [
    r(/(india|indian).{0,40}(us|u\.s\.|american|washington).{0,30}(trade deal|trade pact|bilateral trade agreement)|tariffs?.{0,25}(on india|indian goods|indian exports?).{0,25}(cut|reduc|lower|slash|eas|lift|scrap|withdraw|exempt)|(us|trump).{0,30}(cuts?|reduc|lowers|slashes|eases|lifts|scraps|withdraws).{0,25}tariffs?.{0,25}india|us trade deal.{0,30}tariff/, 'tailwind', 'trade', 'Lower US tariffs on Indian goods restore price competitiveness for exporters.'),
    r(/(us|u\.s\.|trump|washington).{0,30}(tariffs?|duty|duties|levy).{0,40}(india|indian)|tariffs? on (india|indian)|(india|indian).{0,20}(tariff|duty).{0,20}(hike|raise|imposed|50%|25%)/, 'headwind', 'trade', 'Higher US tariffs on Indian goods hurt export margins and order flow.'),
    r(new RegExp('^(?=.*(?:' + kw.source + '))(?=.*(?:\\bfta\\b|free trade|trade (?:deal|pact|agreement)))(?=.*(?:india|indian))'), 'tailwind', 'trade', 'A free-trade agreement cuts duties in a destination market and can widen export volumes.'),
  ];
}

const THEMES = [
  // ---------------------------------------------------------------- energy transition
  {
    id: 'solar', label: 'Solar & wind equipment',
    name: /solar(?! industries| holdings)|photovoltaic|websol|waaree|premier energies|suzlon|inox wind|emmvee|borosil renewables|fujiyama|cmr green|sterling and wilson|vikram solar/i,
    news: /solar (module|cell|panel|wafer|glass|inverter)|polysilicon|wind turbine/i,
    queries: [
      '(solar OR polysilicon OR "solar module" OR "solar cell" OR "solar glass") (China OR "anti-dumping" OR tariff OR duty OR ALMM OR prices OR exports OR safeguard)',
      'India (solar OR wind OR "renewable energy") (policy OR tender OR "PM Surya Ghar" OR capacity OR auction OR subsidy OR installations)',
    ],
    rules: [
      r(/(us|u\.s\.|trump|washington).{0,45}(tariffs?|duty|duties|ban|probe|investigation|antidumping|anti-dumping).{0,45}(solar|india)|solar.{0,35}(us tariffs?|us duties|us probe)/, 'headwind', 'trade', 'US duties or probes hit Indian module exports — the US is a key market for the big listed makers.'),
      r(/anti-?dumping|countervailing|safeguard duty|customs duty.{0,30}(solar|cells?|modules?|wafers?|glass)|\balmm\b|approved list of models|import (curbs?|restrictions?).{0,30}(solar|cells?)|domestic content/, 'tailwind', 'policy', 'Duties or approved-list (ALMM) rules on imported cells, wafers or glass shield Indian manufacturers and support their pricing.'),
      r(/china.{0,45}(curbs?|cuts?|halts?|consolidat|capacity|output|anti-involution|production|crackdown|export (tax|rebate)).{0,40}(polysilicon|solar|modules?|wafers?)|polysilicon.{0,25}(rise|rises|surge|jump|up|hike|climb)|(module|cell|wafer) prices? (rise|rises|up|hike|jump|climb|firm)/, 'tailwind', 'china', 'Tighter Chinese supply or rising global prices improve realisations for Indian makers.'),
      r(/china.{0,40}(dump|oversupply|glut|overcapacity|cheap|price war)|(module|cell|wafer|polysilicon|solar).{0,25}prices? (fall|fell|drop|slump|crash|decline|slide|plunge|tumble)|(oversupply|glut).{0,25}solar/, 'headwind', 'china', 'Falling global module/polysilicon prices or a Chinese glut squeeze margins and the value of inventory.'),
      r(/pm surya ghar|rooftop|subsid(y|ies)|incentive|\bpli\b|production.?linked|viability gap/, 'tailwind', 'policy', 'Subsidies or PLI support directly raise domestic demand or cut the cost of local manufacturing.'),
      r(/curtailment|payment delays?|delays? in (payment|ppa)|ppas?.{0,25}(cancel|delay|unsigned|stuck)|unsigned ppa|transmission.{0,25}(delay|constraint|bottleneck)|discoms?.{0,25}(dues|unpaid|overdue)/, 'headwind', 'demand', 'Curtailment, unsigned PPAs or discom payment delays slow project execution and collections, which hits equipment orders.'),
      r(/(solar|wind|renewable|module|rooftop|storage|bess).{0,30}(tenders?|auctions?|bids?)|(tenders?|auctions?).{0,30}(solar|wind|renewable|module|rooftop|storage|bess)|awarded|capacity addition|gigawatt|\d+(\.\d+)? ?gw\b|installations?.{0,20}(rise|rises|hit|record|jump|surge|grow)|record (solar |wind |pv )?installations?/, 'tailwind', 'demand', 'Large tenders, awards and record installations lift the order book for modules, inverters and turbines.'),
      ...generic(/solar|module|cell|wafer|renewable|wind/),
    ],
  },
  {
    id: 'power', label: 'Power generation & renewables (IPPs)',
    name: /ntpc|adani power|adani green|adani energy|acme solar|kpi green|nhpc|sjvn|jsw energy|tata power|torrent power|cesc|nlc india|power grid|clean max|reliance power|jaiprakash power|rattanindia power|gmr power|ptc india|nava\b|vedanta power|nuclear|hydro/i,
    industries: ['Power'],
    queries: [
      'India (power demand OR "peak demand" OR "electricity demand" OR "coal stock" OR "merchant power" OR "power exchange") (record OR shortage OR prices OR heatwave)',
      'India (renewable OR solar OR wind OR "pumped storage" OR "battery storage" OR thermal) (tender OR auction OR PPA OR tariff OR "capacity addition" OR "CERC")',
    ],
    rules: [
      r(/(power|electricity) demand.{0,30}(record|all-time|peak|surge|jump|rise|rises)|peak (power )?demand.{0,25}(record|all-time|high|hits|touch)|(record|all-time|peak).{0,25}(power|electricity) demand|heatwave.{0,30}(power|electricity|demand)|meets? record.{0,20}(gw|peak)/, 'tailwind', 'demand', 'Record power demand lifts plant load factors and merchant-power prices for generators.'),
      r(/(power|electricity) demand.{0,30}(fall|falls|weak|slump|dip|drop|decline|slow)|demand.{0,15}dips?.{0,15}(power|electricity)/, 'headwind', 'demand', 'Weak power demand lowers plant utilisation and merchant prices.'),
      r(/coal (shortage|stocks? (low|depleted|dwindle)|supply (crunch|shortfall))|fuel shortage|gas shortage/, 'headwind', 'supply', 'Coal or gas shortages cut generation or raise fuel cost for thermal plants.'),
      r(/coal (stocks?|supply|output|production).{0,25}(rise|record|comfortable|adequate|surge|high)|coal prices?.{0,20}(fall|drop|decline|soften|ease)/, 'tailwind', 'supply', 'Ample or cheaper coal supports thermal generation margins.'),
      r(/discoms?.{0,30}(dues|unpaid|overdue|arrears|payment)|late payment surcharge|payment delays?/, 'headwind', 'credit', 'Discom payment delays tie up working capital of generators and transmission companies.'),
      r(/curtailment|ppas?.{0,25}(cancel|delay|unsigned|stuck)|unsigned ppa|transmission.{0,25}(delay|constraint|bottleneck)/, 'headwind', 'execution', 'Curtailment, unsigned PPAs or transmission bottlenecks delay revenue from new renewable capacity.'),
      r(/(module|solar|battery|bess) (prices?|costs?).{0,25}(fall|fell|drop|decline|slump|lower|tumble)/, 'tailwind', 'prices', 'Cheaper modules and batteries cut project capex and help developers\' returns.'),
      r(/(solar|wind|renewable|storage|bess|hybrid|pumped|transmission|capacity|round-the-clock|fdre).{0,30}(tenders?|auctions?|bids?)|(tenders?|auctions?|bids?).{0,30}(solar|wind|renewable|storage|bess|hybrid|pumped|transmission|capacity)|awarded|letter of award|\bloa\b|\bppas?\b.{0,20}(sign|inks|executed|with)|capacity addition|gigawatt|hybrid.{0,15}project|pumped storage|battery storage|commissions?.{0,20}(mw|gw|mwh)/, 'tailwind', 'orders', 'New awards, PPAs and commissioned capacity add to the contracted and operating base.'),
      r(/tariff order|cerc|regulator.{0,20}(approves|allows|clears)|(approves|allows|clears).{0,25}tariff|power tariff.{0,15}(hike|rise|increase)/, 'tailwind', 'regulatory', 'A favourable tariff or regulatory order lifts realisations or allowed returns.'),
      r(/power sector.{0,25}(reform|privati|bill)|electricity (amendment )?bill|discoms? privati/, 'mixed', 'policy', 'Power-sector reform can improve discom finances over time but changes the rules for generators.'),
    ],
  },
  {
    id: 'powerequip', label: 'Power T&D & electrical equipment',
    name: /\babb india|siemens|hitachi energy|ge vernova|cg power|polycab|kei industries|apar industries|transformers|voltamp|bharat heavy|thermax|triveni turbine|td power|schneider|genus power|transrail|r r kabel|finolex cables|havells|quality power|shilchar|diamond power|powerica|lloyds engineering|kec international|techno electric|inox india|hbl|skipper|honeywell automation|elecon|kirloskar electric|bharat bijlee|waaree.*transform|hitachi|insulator/i,
    queries: [
      'India (transmission OR "power grid" OR transformer OR "data centre" OR "power demand" OR "grid capex" OR HVDC OR switchgear) (order OR tender OR investment OR policy OR capex)',
      '(copper OR aluminium) prices (cables OR transformer OR "electrical equipment") India',
    ],
    rules: [
      r(/copper.{0,30}(record|all-time|surge|jump|rally|rises|hits|high|soar)|copper prices?.{0,15}(rise|rises|up|climb|spike)|aluminium.{0,20}(record|surge|jump|rally)/, 'headwind', 'prices', 'Rising copper/aluminium prices raise input cost for cable and equipment makers (recovered only with a lag through price hikes).'),
      r(/copper.{0,30}(fall|falls|drop|slump|decline|slide|plunge|tumble)|copper prices?.{0,15}(fall|fell|down|ease|soften)/, 'tailwind', 'prices', 'Lower copper prices ease input cost for cable and equipment makers.'),
      r(/transmission.{0,40}(capex|investment|tenders?|plan|lakh crore|crore|project|corridor|hvdc)|(ntp|national electricity plan).{0,30}(transmission|capex)|grid.{0,20}(capex|investment|expansion)|\bhvdc\b|green energy corridor/, 'tailwind', 'orders', 'Large transmission and grid capex plans feed orders for transformers, cables, switchgear and EPC players.'),
      r(/data cent(re|er)s?.{0,40}(power|electricity|demand|capacity|investment|campus|gw|mw)|(ai|hyperscale).{0,25}data cent/, 'tailwind', 'demand', 'Data-centre build-outs need heavy power, cooling and cabling equipment — a fast-growing demand pool.'),
      r(/power (demand|consumption).{0,25}(record|surge|jump|rise|high)|peak demand.{0,20}(record|all-time)/, 'tailwind', 'demand', 'Rising power demand pulls forward capex in generation, T&D and distribution.'),
      r(/(capex|capital expenditure).{0,30}(cut|slow|delay|defer|lower)|order (cancellation|delay)|project delays?/, 'headwind', 'orders', 'Capex cuts or project delays slow order inflow and execution.'),
      r(/(discoms?|state utilities).{0,25}(capex|modernis|smart meter|rdss)|smart meters?.{0,20}(rollout|tender|order|award)|\brdss\b/, 'tailwind', 'orders', 'Smart-meter and distribution-upgrade programmes generate steady orders for meters, cables and transformers.'),
      ...generic(/cable|transformer|electrical|power equipment|switchgear|copper/),
    ],
  },
  {
    id: 'ev', label: 'EV & batteries',
    name: /ather|ola electric|olectra|exide|amara raja|electric mobility|tata motors passenger|greaves electric|hero electric|lithium|battery/i,
    queries: [
      '(electric vehicle OR EV OR lithium OR "battery" OR "PM E-DRIVE" OR "rare earth" OR "cell manufacturing") India (sales OR subsidy OR prices OR policy OR China OR "anti-dumping")',
    ],
    rules: [
      r(/rare earth.{0,40}(curb|restrict|ban|halt|export control|shortage|licen[cs]e|supply)|magnets?.{0,25}(shortage|curb|restrict|supply)/, 'headwind', 'china', 'China\'s rare-earth magnet curbs threaten motor supply for EV and two-wheeler makers.'),
      r(/lithium.{0,25}(prices?|carbonate).{0,20}(fall|fell|drop|slump|decline|slide|plunge|low)|battery (pack )?prices?.{0,15}(fall|fell|drop|decline|low)/, 'tailwind', 'prices', 'Cheaper lithium and cells cut EV and battery-pack cost, helping EV makers\' margins and affordability.'),
      r(/lithium.{0,25}(prices?|carbonate).{0,20}(rise|rises|surge|jump|rally|spike|climb|high)|battery (pack )?prices?.{0,15}(rise|rises|jump)/, 'headwind', 'prices', 'Costlier lithium and cells raise EV and battery-pack cost.'),
      r(/pm e-?drive|fame|ev policy|subsid(y|ies).{0,25}(ev|electric)|\bpli\b.{0,25}(acc|battery|auto)|incentive.{0,25}(ev|electric|battery)|import duty.{0,25}(ev|electric vehicle).{0,25}(cut|reduc|lower)/, 'tailwind', 'policy', 'Subsidies, PLI and EV-friendly policy lift adoption or support local cell and vehicle manufacturing.'),
      r(/(ev|electric vehicle|electric two-?wheeler|e-?2w).{0,30}(sales|registrations?).{0,25}(record|surge|jump|rise|rises|grow|high|up)|(record|surge|jump).{0,20}(ev|electric).{0,15}(sales|registrations?)/, 'tailwind', 'demand', 'Rising EV sales and registrations expand volumes for EV makers and cell/charging suppliers.'),
      r(/(ev|electric vehicle|electric two-?wheeler).{0,30}(sales|registrations?).{0,25}(fall|falls|drop|decline|slump|slow|weak|down)|subsid(y|ies).{0,25}(end|withdraw|cut|phase out|reduc)/, 'headwind', 'demand', 'Slowing EV sales or shrinking subsidies cut volumes and pricing power.'),
      r(/anti-?dumping.{0,30}(lithium|battery|cells?)|(import|customs) duty.{0,25}(lithium|cells?|batter)/, 'mixed', 'policy', 'Duties on imported cells help domestic cell makers but raise input cost for EV assemblers.'),
      ...generic(/\bev\b|electric|battery|lithium|auto/),
    ],
  },
  // ---------------------------------------------------------------- defence, rail, infrastructure, capital goods
  {
    id: 'defence', label: 'Defence & shipbuilding',
    name: /hindustan aeronautics|bharat electronics|bharat dynamics|mazag|garden reach|cochin shipyard|data patterns|astra microwave|paras defence|mishra dhatu|zen tech|apollo micro|solar industries|\bbeml\b|axiscades|azad engineering|unimech|\bmtar\b|sigma advanced|defen[cs]e|aerospace|aeronautic|shipbuilders|shipyard|\bdock\b|aequs|ptc industries|kaynes/i,
    queries: [
      'India defence (order OR contract OR "Defence Acquisition Council" OR "Ministry of Defence" OR export OR indigenisation OR "defence budget")',
      'India (shipbuilding OR shipyard OR "maritime") (policy OR order OR subsidy OR Navy OR "financial assistance")',
    ],
    rules: [
      r(/ceasefire|peace (talks|deal|accord)|de-?escalat|tensions? (ease|cool)/, 'headwind', 'geopolitics', 'De-escalation can cool the sentiment premium that builds in defence stocks during conflicts.'),
      r(/defen[cs]e acquisition council|\bdac\b.{0,20}(approves?|clears?|nod|okays?)|acceptance of necessity|\baon\b|approves? (proposals?|procurement).{0,30}(defen|navy|army|air force)/, 'tailwind', 'policy', 'DAC approvals are the first step of big procurements that later become firm orders for Indian defence suppliers.'),
      r(/(signs?|inks?|bags?|wins?|awarded|clinches|secures).{0,50}(contract|order|deal).{0,50}(defen|ministry|navy|army|air force|mod\b|coast guard)|defen[cs]e (order|contract)|ministry of defen[cs]e.{0,30}(contract|order|signs?|inks?)/, 'tailwind', 'orders', 'New Ministry of Defence contracts add directly to the order book and revenue visibility.'),
      r(/defen[cs]e exports?|export (order|deal).{0,25}(defen|missile|brahmos|akash|radar|artillery)|brahmos.{0,20}(export|order|deal)/, 'tailwind', 'demand', 'Export orders widen the market beyond domestic procurement and usually carry better margins.'),
      r(/defen[cs]e (budget|allocation|capex|spending).{0,30}(rise|hike|increase|boost|record|raised|higher|lakh crore)|indigenis|positive indigenisation|import (ban|embargo)|make in india.{0,25}defen|\bidex\b/, 'tailwind', 'policy', 'Higher defence budgets and import bans on foreign kit steer orders to Indian manufacturers.'),
      r(/(border|loc|lac)\b.{0,25}(tension|clash|standoff|firing)|\b(war|conflict|attack|strike|missile|drone)s?\b.{0,30}(india|pakistan|china|border)|operation (sindoor|\w+)/, 'mixed', 'geopolitics', 'Heightened tension raises urgency of procurement, but the sentiment premium can reverse quickly on de-escalation.'),
      r(/(delay|delays|delayed|slip|slips|scrap|scraps|cancel|cancels|blacklist)\w*.{0,40}(deliver|contract|programme|project|order|supply|tejas|engine)|tejas.{0,20}(delay|engine)|supply chain.{0,20}delay/, 'headwind', 'execution', 'Delivery delays or cancelled programmes defer revenue recognition and can trigger penalties.'),
      r(/shipbuilding.{0,30}(policy|scheme|financial assistance|cluster|fund|push|mission)|maritime (development fund|vision|amrit kaal)|(navy|naval).{0,30}(orders?|contracts?|p-?75)|(orders?|contracts?|build|construct|procure)\w*.{0,30}(frigates?|destroyers?|submarines?|corvettes?)/, 'tailwind', 'policy', 'Shipbuilding support and naval orders feed a multi-year yard order book.'),
      ...generic(/defen[cs]e|aerospace|military|arms|shipbuild/),
    ],
  },
  {
    id: 'railways', label: 'Railways & rail infrastructure',
    name: /rail|wagon|texmaco|titagarh|\brvnl\b|\bircon\b|\brites\b|irctc|jupiter wagons|railtel|kernex|stone india|hbl|kalyani rail/i,
    queries: [
      '"Indian Railways" (order OR tender OR "Vande Bharat" OR Kavach OR capex OR budget OR wagons OR locomotives OR "freight loading")',
    ],
    rules: [
      r(/railway (budget|capex|allocation|outlay).{0,30}(rise|hike|increase|record|boost|raised|higher|lakh crore)|(capex|allocation|outlay).{0,20}railways?.{0,20}(rise|hike|record|boost|raised)/, 'tailwind', 'policy', 'A bigger railway capex outlay feeds track, signalling, wagon and rolling-stock orders.'),
      r(/(vande bharat|amrit bharat|kavach).{0,40}(orders?|tenders?|contracts?|awards?|bids?|procure\w*|manufactur\w*|production|rollout)|(orders?|tenders?|contracts?|awards?|bids?).{0,40}(vande bharat|amrit bharat|kavach)|wagons?.{0,25}(order|tender|bid|award)|locomotives?.{0,25}(order|tender|award)|(order|tender|award|contract).{0,25}(wagons?|locomotives?|coaches|rail)|\bletter of (award|acceptance)\b.{0,30}rail/, 'tailwind', 'orders', 'Rolling-stock and signalling tenders (Vande Bharat, Kavach, wagons) turn into multi-year order books.'),
      r(/freight loading.{0,25}(record|rise|rises|jump|grow|high)|record freight|irctc.{0,25}(record|ticket|booking)/, 'tailwind', 'demand', 'Rising freight loading and ticketing support volumes and cash flows in the rail ecosystem.'),
      r(/freight loading.{0,25}(fall|falls|drop|decline|dip|weak)|(train|rail)(way)? (accident|crash)\w*.{0,30}(kill|dead|death|injur|major|tragedy|toll)|derail(s|ed|ment)/, 'headwind', 'demand', 'Weaker freight volumes or safety incidents can slow spending and draw regulatory scrutiny.'),
      r(/payment delays?|order (cancel|delay)|tender (cancel|scrap|delay)|(project|line).{0,20}(delay|stalled|stuck)/, 'headwind', 'execution', 'Tender cancellations, project delays or payment delays defer revenue and stretch working capital.'),
    ],
  },
  {
    id: 'infra', label: 'Infrastructure & EPC',
    name: /larsen|construct|infra|buildcon|projects|engineers india|\bncc\b|kalpataru|kec |dilip|\birb\b|knr|pnc|h\.?g\.? infra|hindustan construction|afcons|ceigall|nbcc|power mech|welspun enterprises|cemindia|techno electric|jsw infra/i,
    industries: ['Construction'],
    queries: [
      'India (infrastructure OR highways OR NHAI OR "road projects" OR "government capex" OR "Union Budget capex") (awards OR tenders OR spending OR "order inflow" OR slowdown)',
    ],
    rules: [
      r(/(govt|government|centre|union).{0,20}capex.{0,25}(rise|jump|surge|boost|higher|record|lakh crore|accelerat)|capital expenditure.{0,25}(rise|jump|surge|record|higher|boost)|infra(structure)? (spending|outlay).{0,20}(rise|jump|record|boost)/, 'tailwind', 'orders', 'More government capex widens the tender pipeline for EPC and road/rail builders.'),
      r(/(govt|government|centre|union).{0,20}capex.{0,25}(slow|slump|fall|drop|cut|decline|lag|weak)|capex.{0,15}(slowdown|slows|falls|drops|lags)|model code of conduct|election.{0,25}(slows?|halts?).{0,20}(spending|projects|tenders)/, 'headwind', 'orders', 'Slower government capex or an election pause thins awards and delays billing.'),
      r(/nhai.{0,30}(awards?|tenders?|bids?|projects?)|highway.{0,25}(awards?|tenders?|projects?).{0,20}(rise|surge|record|pick up|accelerat|lakh crore)|order inflow.{0,20}(rise|jump|surge|record|strong)/, 'tailwind', 'orders', 'A stronger award pace drives order inflow for road and infrastructure contractors.'),
      r(/(steel|cement|bitumen|diesel)\b.{0,30}(prices?|costs?).{0,20}(rise|rises|surge|jump|hike|spike|climb)|bitumen.{0,20}(rise|jump|surge)/, 'headwind', 'prices', 'Higher steel, cement, bitumen or fuel prices squeeze margins on fixed-price contracts.'),
      r(/(payment|receivables?).{0,20}(delay|stuck|pending|overdue|dues)|arbitration.{0,25}(award|dues)|project (delay|stalled|stuck)/, 'headwind', 'credit', 'Payment delays and stuck projects lock up working capital.'),
      r(/rate cut|repo rate.{0,15}(cut|reduc|lower)/, 'tailwind', 'rates', 'Lower interest rates cut borrowing cost for leveraged contractors and developers.'),
    ],
  },
  {
    id: 'capgoods', label: 'Industrial capital goods',
    name: /cummins|elgi|kirloskar|grindwell|timken|\bksb\b|praj|aia engineering|carborundum|jyoti cnc|lakshmi machine|ion exchange|triveni|bharat forge|happy forgings|ramkrishna forgings|tega|bem[l]|escorts|action construction|hbl|cg power|skf|schaeffler|elecon|honeywell|thermax|syrma|data patterns|mazagon|apar|polycab/i,
    industries: ['Capital Goods'],
    queries: [
      'India (PMI OR "industrial production" OR IIP OR "private capex" OR "capital goods" OR "order inflow" OR "manufacturing") (growth OR slowdown OR expansion OR contraction OR revival)',
    ],
    rules: [
      r(/pmi.{0,30}(expan|rise|rises|rose|jump|high|strong|above 5[0-9])|manufacturing pmi.{0,20}(at|hits|touch|climb)|iip.{0,20}(rise|rises|jump|grows|high|growth)|industrial (output|production).{0,20}(rise|rises|jump|grows|high|growth)/, 'tailwind', 'demand', 'Strong PMI/IIP readings point to rising factory activity and equipment demand.'),
      r(/pmi.{0,30}(contract|fall|falls|fell|drop|dip|slow|low|below 5[0-9])|iip.{0,20}(fall|falls|dip|drop|contract|slows)|industrial (output|production).{0,20}(fall|falls|dip|drop|contract|slows)/, 'headwind', 'demand', 'Weak PMI/IIP readings point to slowing factory activity and deferred equipment orders.'),
      r(/private (sector )?capex.{0,25}(revive|revival|rise|jump|pick|surge|rebound|investment cycle)|(capex|investment) cycle.{0,20}(revive|pick|turn|strong)|order inflow.{0,20}(rise|jump|surge|record|strong)/, 'tailwind', 'orders', 'A private-capex revival lifts order inflows for machinery and engineering companies.'),
      r(/private (sector )?capex.{0,25}(slow|weak|delay|fall|fell|drop|muted|cut)|order (book|inflow).{0,20}(weak|fall|decline|slow)|capex (cut|slash|defer|delay)/, 'headwind', 'orders', 'Weak private capex or deferred investment slows order inflow.'),
      r(/steel.{0,25}(prices?|costs?).{0,20}(rise|jump|surge|hike|spike)|raw material (cost|prices?).{0,15}(rise|jump|surge)/, 'headwind', 'prices', 'Higher steel and raw-material prices squeeze margins unless pass-through clauses apply.'),
      ...generic(/machinery|engineering|capital goods|industrial|equipment/),
    ],
  },
  // ---------------------------------------------------------------- financials
  {
    id: 'banks', label: 'Banks',
    name: /\bbank\b|bank$/i,
    queries: [
      'RBI (repo rate OR "monetary policy" OR CRR OR liquidity OR "risk weights" OR "credit growth" OR deposits OR NPA) banks India',
    ],
    rules: [
      r(/pause.{0,20}rate cuts?|no (fresh |further |more )?rate cuts?|(holds?|keeps?|leaves?|maintains?|retains?).{0,15}(repo|policy rate|rates?).{0,15}(unchanged|steady|on hold)|status quo|rate cuts?.{0,20}(off the table|unlikely|ruled out|delayed|on hold|pause)|rbi.{0,15}(on hold|pauses)/, 'mixed', 'rates', 'With rates on hold there is no fresh relief on funding cost or loan demand, but lending margins stay supported.'),
      r(/(calibrated )?tighten(ing)?.{0,25}(stance|bias|cycle|monetary|policy|liquidity)|hawkish|rate hikes?|rbi.{0,12}hikes?|hikes?.{0,12}rbi/, 'mixed', 'rates', 'A tightening stance raises yields on floating loans but can slow credit growth and raise bond-portfolio losses.'),
      r(/risk weights?.{0,30}(cut|reduc|lower|eas|relax|rollback)|rbi.{0,30}(eases?|relaxes?|softens?|lifts?).{0,30}(norms?|rules?|curbs?|restrictions?|provisioning|lcr)|(eases?|relaxes?|cuts?).{0,15}(provisioning|lcr)/, 'tailwind', 'regulatory', 'Lighter capital or provisioning rules free up capital and lift lending capacity.'),
      r(/rbi.{0,30}(curbs?|restricts?|bars?\b|bans?\b|cracks? down|stricter)|risk weights?.{0,30}(hike|rais|increase|higher)|(stricter|tighter).{0,20}(norms?|rules?|provisioning)/, 'headwind', 'regulatory', 'Tighter RBI rules raise capital/provisioning needs and can curb growth.'),
      r(/crr.{0,20}(cut|reduc|lower)|liquidity.{0,25}(infusion|injection|easing|surplus|boost)|omo purchases?|(rbi|central bank).{0,20}infuses?/, 'tailwind', 'rates', 'Easier liquidity lowers funding cost and supports lending.'),
      r(/(repo|policy) rate.{0,20}(cut|reduc|lower|slash)|rate cut|rbi cuts?/, 'mixed', 'rates', 'A rate cut lifts loan demand and bond gains, but compresses margins for banks whose loans reprice with the repo rate.'),
      r(/(repo|policy) rate.{0,20}(hike|raise|increase)|rate hike|rbi (hikes|raises)/, 'mixed', 'rates', 'A rate hike widens margins on floating loans but can slow credit growth and raise bond-portfolio losses.'),
      r(/(npas?|gnpa|slippages?|bad loans?|stressed assets?).{0,30}(fall|falls|fell|decline|improv|lowest|drop|ease|down)/, 'tailwind', 'credit', 'Falling bad loans mean lower provisions and higher profit.'),
      r(/(npas?|gnpa|slippages?|bad loans?|stress|stressed).{0,30}(rise|rises|rose|jump|spike|worsen|surge|increase|climb|up)/, 'headwind', 'credit', 'Rising bad loans raise provisions and erode profit.'),
      r(/(credit|loan) growth.{0,25}(slow|weak|moderat|lag|fall|drop|low|muted|sluggish)|deposit (growth|crunch|mobilisation).{0,25}(slow|weak|lag|pressure|concern)|deposit.{0,15}(crunch|squeeze)/, 'headwind', 'demand', 'Slow loan growth or tight deposits limit earnings growth and raise funding cost.'),
      r(/(credit|loan) growth.{0,25}(pick|rise|jump|surge|strong|rebound|accelerat|double|improv)/, 'tailwind', 'demand', 'Faster loan growth supports interest income.'),
      r(/nims?\b.{0,25}(compress|shrink|pressure|decline|fall|narrow|contract)|margin (pressure|compression)/, 'headwind', 'rates', 'Margin compression reduces net interest income.'),
      r(/merger.{0,30}(public sector|psu|state-run|bank)|consolidation.{0,20}(psu|public sector) banks?|privati[sz]ation.{0,25}bank|stake sale.{0,25}bank/, 'mixed', 'policy', 'Consolidation or divestment plans can re-rate PSU banks, but the timing is uncertain.'),
    ],
  },
  {
    id: 'nbfc', label: 'NBFCs & housing finance',
    name: /financ|finserv|housing|\bcapital\b|credit|fincorp|leasing|microfin|\bfinance\b|sundaram|muthoot|manappuram|bajaj holdings|tata investment|authum|\bifci\b|\bhudco\b|\brec\b|irfc|ireda|renewable energy development|northern arc|religare|edelweiss|piramal|poonawalla|l&t finance|shriram/i,
    industries: ['Financial Services'],
    queries: [
      'NBFC OR "housing finance" OR microfinance OR "gold loan" India (RBI OR "rate cut" OR "asset quality" OR funding OR "risk weights" OR "gold prices")',
    ],
    rules: [
      r(/risk weights?.{0,35}(cut|reduc|lower|eas|relax|rollback)|rbi.{0,30}(eases?|relaxes?|softens?).{0,30}(nbfc|norms?|rules?|lending)|(banks?|lenders?).{0,25}(lending to|loans? to) nbfcs?.{0,20}(eas|relax|revive|rise|pick)/, 'tailwind', 'regulatory', 'Lower risk weights on bank lending to NBFCs cut their funding cost and widen access to money.'),
      r(/rbi.{0,30}(curbs?|restricts?|tighten\w*|bars?\b|bans?\b|cracks? down|stricter).{0,30}(nbfc|lender|gold loan|micro|lending|finance)|gold loan.{0,25}(norms?|curbs?|rules?).{0,15}(tighten|stricter|new)/, 'headwind', 'regulatory', 'Tighter RBI rules on NBFC lending (gold loans, microfinance, unsecured) cap growth or raise compliance cost.'),
      r(/(repo|policy) rate.{0,20}(cut|reduc|lower|slash)|rate cut|rbi cuts?/, 'tailwind', 'rates', 'NBFCs fund themselves mostly with borrowings, so lower rates cut funding cost and can widen spreads.'),
      r(/(repo|policy) rate.{0,20}(hike|raise|increase)|rate hike/, 'headwind', 'rates', 'Higher rates lift funding cost faster than lending yields for many NBFCs.'),
      r(/(risks?|concerns?|threat|worr\w+|pose[sd]?).{0,40}(microfinance|asset quality|collection)|(microfinance|asset quality|collection).{0,40}(risks?|concerns?|threat|worr\w+)/, 'headwind', 'credit', 'Rising risks to microfinance collections and asset quality point to higher credit costs.'),
      r(/(microfinance|mfi|microloan).{0,30}(stress|delinquen|defaults?|npa|slippages?|rise|spike|worsen|concern)|(stress|delinquen).{0,20}(microfinance|unsecured|personal loans?)/, 'headwind', 'credit', 'Rising delinquencies in microfinance or unsecured credit mean higher credit costs.'),
      r(/(microfinance|mfi|asset quality|collection efficiency).{0,30}(improv|recover|rebound|stabilis|better)/, 'tailwind', 'credit', 'Improving collections and asset quality cut credit costs.'),
      r(/gold (price|prices|rate).{0,25}(record|all-time|surge|jump|rally|high|rise|rises)|gold loans?.{0,25}(growth|surge|jump|boom|demand|soar)/, 'tailwind', 'prices', 'Higher gold prices raise loan-to-value headroom and gold-loan demand (good for gold-loan NBFCs).'),
      r(/housing (loan|finance).{0,25}(demand|growth).{0,20}(rise|surge|strong|pick|jump)|home loan.{0,25}(growth|demand).{0,15}(rise|surge|strong|pick|jump)/, 'tailwind', 'demand', 'Stronger housing credit demand raises disbursements.'),
    ],
  },
  {
    id: 'capmarkets', label: 'Capital markets, AMCs & brokers',
    name: /asset management|\bamc\b|wealth|securities|broking|exchange|depository|\bbse\b|\bmcx\b|\bkfin|\bcams\b|computer age|crisil|angel one|nuvama|360 one|motilal oswal|jm financial|iifl capital|share india|anand rathi|choice international|cdsl|groww|billionbrains|indian energy exchange/i,
    queries: [
      '(SEBI OR "SIP inflows" OR "mutual fund" OR "F&O" OR "derivatives" OR "trading volumes" OR "STT" OR "demat accounts" OR IPO) India markets (rule OR curbs OR record OR inflows OR volumes OR tax)',
    ],
    rules: [
      r(/sebi.{0,40}(curbs?|restricts?|tighten|crack|new rules?|norms?|cap|limit|ban|weekly expir|lot size|margin).{0,40}(f&o|derivatives?|options?|futures?|expir|broker|trading)|(f&o|derivatives?|options?).{0,30}(curbs?|crackdown|tighten|stricter|lot size)|stt.{0,20}(hike|rais|increase)|transaction tax.{0,15}(hike|rais)/, 'headwind', 'regulatory', 'F&O curbs or a higher transaction tax cut trading volumes — the main earnings driver for brokers and exchanges.'),
      r(/sebi.{0,30}(eases?|relaxes?|allows?|approves?|clears?|nod|reduces?|cuts?).{0,30}(norms?|rules?|fees?|charges?|expense ratio|tickets?)|stt.{0,20}(cut|reduc|lower|scrap)|(eases?|relaxes?).{0,15}(f&o|derivatives?)/, 'tailwind', 'regulatory', 'Lighter SEBI rules or lower taxes encourage participation and volumes.'),
      r(/sip (inflows?|flows?|contributions?).{0,25}(record|high|surge|jump|cross|rise|rises)|(mutual fund|mf) (aum|inflows?).{0,20}(record|high|surge|jump|cross|rise)|equity (mutual fund )?inflows?.{0,15}(surge|jump|record|rise)/, 'tailwind', 'demand', 'Record SIP and mutual-fund inflows lift AUM and fee income for AMCs, registrars and distributors.'),
      r(/(mutual fund|equity|sip).{0,20}(outflows?|redemptions?).{0,20}(surge|jump|rise|record|high|spike)|sip (stoppage|closures?).{0,20}(rise|jump|surge)|sip inflows?.{0,20}(fall|falls|drop|decline|dip)/, 'headwind', 'demand', 'Outflows and SIP closures shrink AUM and fee income.'),
      r(/sensex|nifty.{0,30}(record|all-time|high|rally|surge)|market.{0,20}(record high|all-time high)|(ipo|ipos?).{0,25}(boom|record|surge|pipeline|flurry|rush)|demat accounts?.{0,20}(record|jump|surge|cross|rise)/, 'tailwind', 'demand', 'A strong market and a busy IPO pipeline lift volumes, AUM and underwriting income.'),
      r(/(sensex|nifty).{0,30}(crash|tumble|plunge|slump|sell-?off|bear|correction|falls? \d)|fpis?.{0,25}(sell|outflow|exit|dump|pull).{0,25}(record|heavy|massive|crore)|(market|stocks?).{0,15}(crash|sell-?off|rout)/, 'headwind', 'demand', 'A falling market and FPI selling hit volumes, AUM and sentiment-linked fee income.'),
    ],
  },
  {
    id: 'insurance', label: 'Insurance',
    name: /insurance|assurance|\blife\b.{0,25}(insurance|corporation)|lic\b|lombard|niva bupa|star health|hdfc life|sbi life|icici prudential life|new india|gic\b|general insurance/i,
    queries: [
      'insurance India (IRDAI OR GST OR premium OR "health insurance" OR "claims" OR "commission" OR "new business") policy OR growth OR regulation',
    ],
    rules: [
      r(/gst.{0,30}(exempt|waive|cut|reduc|scrap|remov|nil).{0,30}(insurance|premium)|insurance.{0,25}gst.{0,15}(exempt|cut|waive|reduc)/, 'tailwind', 'policy', 'GST relief on premiums makes policies cheaper and supports volume growth, while input-tax credit effects on margins are worth checking.'),
      r(/irdai.{0,30}(cap|curb|restrict|limit|cut).{0,20}(commission|expenses?|surrender|charges?)|irdai.{0,25}(penalt|fine|ban|show.?cause|crack)|surrender value.{0,20}(norms?|rules?|hike)/, 'headwind', 'regulatory', 'Commission caps, higher surrender values or IRDAI penalties cut margins or disrupt distribution.'),
      r(/irdai.{0,30}(eases?|relaxes?|allows?|approves?|clears?|permits?).{0,30}(norms?|rules?|fdi|expenses?|products?)|fdi.{0,20}insurance.{0,20}(100|hike|raise|increase|allow)/, 'tailwind', 'regulatory', 'Looser IRDAI rules or higher FDI limits improve capital access and growth room.'),
      r(/(premium|new business|vnb|apE).{0,30}(growth|surge|jump|rise|rises|record|strong|high)|health insurance.{0,20}(demand|growth|penetration).{0,15}(rise|surge|strong)/, 'tailwind', 'demand', 'Faster premium and new-business growth supports earnings.'),
      r(/(claims?|claim ratio|loss ratio).{0,25}(rise|jump|spike|surge|high|worsen|increase)|(premium|new business).{0,20}(fall|decline|drop|slump|weak|slow)/, 'headwind', 'demand', 'Higher claims or slowing premium growth hurt underwriting margins.'),
    ],
  },
  {
    id: 'itservices', label: 'IT services & tech exporters',
    name: /infosys|\btcs\b|tata consultancy|wipro|hcl tech|tech mahindra|\bltm\b|ltimindtree|coforge|persistent|mphasis|hexaware|birlasoft|cyient|kpit|zensar|sonata|mastek|happiest minds|tata elxsi|tata technologies|intellect|oracle financial|newgen|black box|datamatics|firstsource|eclerx|sagility|l&t technology|software|infotech|technolog(y|ies)|info systems|fractal|latent view|affle|capillary|rategain|tanla|e2e|netweb/i,
    industries: ['Information Technology'],
    queries: [
      '(Indian IT OR "IT services" OR Nasscom OR "H-1B" OR "US tech spending" OR "AI deal" OR "deal wins" OR "discretionary spending") India IT (TCS OR Infosys OR Wipro OR HCLTech OR demand OR visa OR outlook)',
      'rupee dollar (IT exporters OR "Indian IT" OR "currency") OR "AI disruption" IT services India',
    ],
    rules: [
      r(/h-?1b.{0,40}(fee|curbs?|restrict|cap|ban|tighten|hike|\$100,?000|rules?|lottery|crackdown|visa)|visa (fee|curbs?|restrict|rules?).{0,25}(h-?1b|indian it)|(hire act|outsourcing tax).{0,25}(us|senate|bill)/, 'headwind', 'regulatory', 'US visa fee hikes or outsourcing curbs raise onsite cost and risk reducing work sent to Indian IT firms.'),
      r(/(ai|generative ai|agentic|anthropic|openai|claude).{0,40}(disrupt|threat|deflat|replace|cannibal|eat|erode|hit|pressure|wipe|fear|sell-?off|rout).{0,40}(it|software|services|tcs|infosys|outsourc)|(it|software|services|outsourc).{0,30}(ai disruption|ai threat|ai fears?)|ai.{0,10}(fears?|scare)/, 'headwind', 'competition', 'Fears that AI automation deflates services revenue and pricing weigh on IT-services valuations.'),
      r(/(ai|generative ai|agentic).{0,40}(deal|demand|spending|boom|adoption|opportunit|projects?|revenue|order|contract).{0,40}(it|services|tcs|infosys|wipro|hcl|tech mahindra|coforge|persistent)|(it|services|tcs|infosys|wipro|hcl).{0,40}(ai.{0,10}(deal|order|demand|win|contract|partnership))/, 'mixed', 'demand', 'AI projects add new work, but the revenue per project and the deflation of legacy work are both uncertain.'),
      r(/\b(mega|large|big|multi-?year|\$\d+\s*(million|billion|mn|bn)|tcv).{0,25}(deal|contract|order|win)|wins?.{0,25}(deal|contract).{0,20}(worth|\$)|(deal|contract).{0,25}(worth|valued).{0,10}\$/, 'tailwind', 'orders', 'Large multi-year deal wins add to revenue visibility.'),
      r(/rupee.{0,30}(record low|all-time low|weak|weakens|falls?|fell|slides?|slips?|slumps?|sinks?|tumbles?|dips?|declines?|depreciat|hits? \d|breach|lower)|dollar.{0,15}(strong|surge|rally|jump).{0,15}rupee/, 'tailwind', 'currency', 'A weaker rupee lifts rupee revenue and margins of dollar-billing IT exporters.'),
      r(/rupee.{0,30}(strengthen|appreciat|recover|rallies|rally|rises? (against|vs|to)|gains? (against|vs|to) (the )?(us )?dollar|jumps?)/, 'headwind', 'currency', 'A stronger rupee trims rupee revenue and margins of dollar-billing IT exporters.'),
      r(/(us|u\.s\.|american).{0,25}(recession|slowdown|downturn|layoffs?|job cuts?)|(clients?|banks?|bfsi|retail).{0,25}(cut|slash|trim|defer|delay).{0,25}(it )?(spend|budget|project)|discretionary (spend|spending|demand).{0,20}(weak|slow|soft|cut|muted|fall)|(it|tech).{0,15}(spend|spending|budgets?).{0,20}(cut|weak|slow|muted|fall)/, 'headwind', 'demand', 'Client budget cuts or a US slowdown delay discretionary IT projects and slow growth.'),
      r(/(us|u\.s\.|american).{0,20}(rate cut|fed cut|fed lower|recovery|rebound|growth).{0,20}|(it|tech).{0,15}(spend|spending|budgets?|demand).{0,20}(rebound|recover|pick|revive|rise|improve|strong)|(fed|federal reserve).{0,15}(cuts?|lowers?)/, 'tailwind', 'demand', 'Lower US rates and a client spending recovery are what unlock delayed tech projects.'),
      ...generic(/\bit\b|software|technology|services/),
    ],
  },
  // ---------------------------------------------------------------- healthcare
  {
    id: 'pharma', label: 'Pharma & CDMO',
    name: /pharm|laborator|lifescience|life sciences|biotech|biocon|cipla|lupin|zydus|sun pharma|dr\.? reddy|divi|aurobindo|torrent pharma|alkem|glenmark|natco|granules|laurus|gland|ipca|ajanta|mankind|abbott india|pfizer|glaxo|sanofi|syngene|neuland|piramal pharma|wockhardt|strides|emcure|eris|marksans|caplin|biocon|suven|cohance|sai life|anthem bio|rubicon|senores|shilpa|onesource|supriya|blue jet|akums|concord|indegene|aarti pharma|acutaas|jubilant pharmova|viyash|poly medicure|unichem|alembic/i,
    industries: ['Healthcare'],
    queries: [
      '(USFDA OR "US FDA" OR "pharma tariffs" OR "generic drug" OR "drug pricing" OR "NPPA" OR "BIOSECURE" OR "Section 232") (India pharma OR Indian drugmakers OR generics OR sun pharma OR cipla OR lupin)',
      '(semaglutide OR GLP-1 OR "patent expiry" OR "US generics pricing" OR "API prices China" OR "CDMO") India pharma',
    ],
    rules: [
      r(/(warning letter|import alert|form 483|\boai\b|observations?).{0,40}(usfda|us fda|fda|plant|facility|unit)|(usfda|us fda|fda).{0,40}(warning letter|import alert|form 483|\boai\b|observations?|inspection.{0,20}(issue|flag|raises|finds)|bans?|blocks?)/, 'headwind', 'regulatory', 'A USFDA warning letter, import alert or adverse inspection can block US shipments from a plant and delay approvals.'),
      r(/(usfda|us fda|fda).{0,30}(approv|nod|clear|tentative approval|go-?ahead|green light|eir)|(approv|nod|clears?|tentative approval).{0,30}(usfda|us fda|from (the )?fda|u\.?s\.? fda)/, 'tailwind', 'regulatory', 'A USFDA approval or clean inspection opens or protects a US revenue stream.'),
      r(/biosecure.{0,30}|(china|chinese).{0,30}(cdmo|api|drug ?makers?|biotech).{0,30}(ban|restrict|curb|bar|block|sanction)|china plus one.{0,25}(pharma|api|cdmo)/, 'tailwind', 'china', 'Curbs on Chinese CDMOs/API suppliers shift outsourced work and supply contracts toward Indian players.'),
      r(/(pharma|pharmaceutical|drug|medicine)s?.{0,30}(tariffs?|duty|duties|levy).{0,30}(exempt|exclude|spare|carve)|generics?.{0,25}(exempt|spared|excluded|carved out).{0,25}(tariff|duty)|(exempt|spare|exclude).{0,25}generic/, 'tailwind', 'trade', 'A carve-out for generics from US pharma tariffs protects India\'s largest export category.'),
      r(/(pharma|pharmaceutical|drug|medicine)s?.{0,30}(tariffs?|duty|duties|levy|section 232).{0,30}(100|200|25|50|impose|hike|threat|announce|on imported|india)|(trump|us).{0,25}tariffs?.{0,25}(pharma|drugs?|medicines?|generic)/, 'headwind', 'trade', 'US tariffs on imported drugs would raise costs or squeeze margins for Indian exporters unless generics are exempt.'),
      r(/(generic|us generics?).{0,25}(pricing|prices?).{0,20}(erosion|pressure|fall|decline|slump|drop)|price erosion|channel consolidation.{0,20}us|(us|base) business.{0,25}(pressure|decline|weak|slow)/, 'headwind', 'prices', 'Price erosion in the US generics market cuts revenue and margins for exporters.'),
      r(/nppa.{0,30}(cut|reduc|cap|control|ceiling|fix|price)|dpco|price control.{0,25}(drugs?|medicines?|formulations?)|trade margin.{0,15}(cap|rationalis)|uniform code.{0,20}(pharma|marketing)/, 'headwind', 'regulatory', 'Domestic price caps or marketing-code rules trim India-formulation pricing and margins.'),
      r(/semaglutide|glp-?1|tirzepatide|patent (expiry|expires|cliff).{0,25}(drug|blockbuster)|launch(es)?.{0,20}generic.{0,20}(ozempic|wegovy|semaglutide)/, 'tailwind', 'demand', 'Big patent expiries such as semaglutide create large generic opportunities for Indian makers.'),
      r(/(api|intermediates?|key starting materials?).{0,25}(prices?|costs?).{0,20}(rise|rises|jump|surge|spike|hike|climb)|china.{0,25}(api|kSM).{0,20}(curbs?|prices?.{0,10}(rise|hike|surge)|supply (cut|disruption))/, 'headwind', 'prices', 'Costlier Chinese APIs and intermediates raise input cost for formulation makers.'),
      r(/(api|intermediates?).{0,25}prices?.{0,20}(fall|fell|drop|decline|slump|ease|soften)|china.{0,25}(dump|oversupply).{0,25}(api|intermediate)/, 'mixed', 'prices', 'Cheaper APIs help formulation makers\' margins but squeeze Indian API producers.'),
      ...generic(/pharma|drug|medicine|generic|medical/),
    ],
  },
  {
    id: 'healthservices', label: 'Hospitals & diagnostics',
    name: /hospital|healthcare|health care|medical|medicare|\bkims\b|krishna institute|narayana|fortis|apollo hospitals|aster dm|rainbow|max healthcare|yatharth|global health|nephro|lal path|metropolis|thyrocare|vijaya diagnostic|medplus|entero|park medi|jeena sikho|diagnostic/i,
    queries: [
      'India (hospitals OR "private hospitals" OR diagnostics OR "health insurance" OR "CGHS" OR "Ayushman Bharat" OR "medical tourism") (occupancy OR ARPOB OR "bed addition" OR rates OR policy OR demand)',
    ],
    rules: [
      r(/(ayushman bharat|pm-?jay|cghs).{0,30}(rate|package|tariff|expan|cover|hike|revis|raise)|health cover.{0,20}(expan|rais|hike|senior)/, 'mixed', 'policy', 'Government scheme expansion adds patient volume, but package rates are usually lower than cash/insured rates.'),
      r(/hospital.{0,25}(bed|capacity).{0,20}(addition|expan|add|launch|new)|bed additions?|new hospital.{0,20}(launch|open|commission|acquire)|(acquire|acquisition).{0,25}hospital/, 'tailwind', 'orders', 'New beds and hospital acquisitions are the main lever for revenue growth in this business.'),
      r(/occupancy.{0,20}(high|rise|rises|jump|improv|strong|record)|arpob.{0,20}(rise|jump|growth|high|improv)|medical tourism.{0,20}(rise|jump|boom|growth|surge|record)/, 'tailwind', 'demand', 'Higher occupancy, revenue per bed and medical-tourism inflows lift earnings.'),
      r(/(insurers?|insurance companies|tpas?).{0,30}(dispute|standoff|cashless.{0,15}(halt|suspend|stop)|rate cut|cap|curb|price cap)|cashless.{0,20}(halt|suspend|stop|denied)|(price|rate|package) cap.{0,25}(hospital|treatment)/, 'headwind', 'regulatory', 'Insurer–hospital disputes or rate caps threaten cashless volumes and pricing.'),
      r(/gst.{0,25}(health|diagnostic|medical|hospital)|input tax credit.{0,25}(hospital|health)|(hospital|healthcare).{0,30}(regulat|price control|cap).{0,20}(rates?|charges?)/, 'mixed', 'regulatory', 'Tax or price-control changes for healthcare services alter margins; read the detail.'),
      r(/(diagnostics?|pathology|lab) (chains?|market).{0,25}(competition|price war|discount)|(competition|price war).{0,25}diagnostic|(pharmacy|online).{0,20}(diagnostic|lab test).{0,20}(discount|compet)/, 'headwind', 'competition', 'Aggressive competition in diagnostics compresses pricing and margins.'),
    ],
  },
  // ---------------------------------------------------------------- autos
  {
    id: 'autos', label: 'Autos & auto components',
    name: /maruti|mahindra & mahindra|tata motors|bajaj auto|hero motocorp|eicher|tvs motor|ashok leyland|hyundai motor|force motors|escorts kubota|sml mahindra|bosch|motherson|sona blw|uno minda|minda|endurance|bharat forge|sundram|schaeffler|craftsman|sansera|gabriel|subros|jbm auto|lumax|pricol|ramkrishna forgings|jamna|belrise|varroc|fiem|tenneco|zf commercial|cie automotive|banco products|dhoot|sedemac|spr auto|tube investments|asahi india|tvs|auto\b|automotive|motors?$/i,
    industries: ['Automobile and Auto Components'],
    queries: [
      '(auto sales OR "car sales" OR "two-wheeler" OR SUV OR "GST cut" OR "commercial vehicle" OR "rare earth" OR "semiconductor shortage" OR "auto tariffs") India auto (demand OR sales OR inventory OR policy OR supply)',
    ],
    rules: [
      r(/rare earth.{0,40}(curb|restrict|ban|halt|export control|shortage|licen[cs]e|supply)|magnets?.{0,25}(shortage|curb|restrict|supply)|(chip|semiconductor|nexperia).{0,25}(shortage|crunch|supply (issue|disruption|crisis)|halt)/, 'headwind', 'supply', 'Shortages of rare-earth magnets or chips can stall production lines and delay deliveries.'),
      r(/gst.{0,30}(cut|reduc|lower|slash|rate rationali).{0,35}(car|vehicle|two-?wheeler|auto|suv|tractor|small cars?)|(car|vehicle|two-?wheeler|auto|tractor)s?.{0,25}gst.{0,15}(cut|reduc|lower|slash)|auto.{0,15}gst.{0,10}(relief|benefit|cut)/, 'tailwind', 'policy', 'A GST cut makes vehicles cheaper, which lifts affordability and sales volume.'),
      r(/(us|u\.s\.|trump|washington).{0,30}(tariffs?|duty|duties).{0,30}(auto|car|vehicle|parts?|components?)|(auto|car|vehicle).{0,15}(parts?|components?).{0,25}(us|u\.s\.).{0,15}tariffs?/, 'headwind', 'trade', 'US tariffs on vehicles or parts hit component exporters and OEMs with US-linked business.'),
      r(/(retail|domestic|passenger vehicle|pv|car|two-?wheeler|2w|cv|tractor|suv).{0,30}(sales|registrations?|demand|dispatches|volumes?).{0,25}(rise|rises|rose|jump|surge|record|grow|growth|strong|up|high|double|festive|best)|(record|best|highest).{0,20}(sales|registrations?|dispatches).{0,25}(auto|car|vehicle|month|festive|tractor|two)/, 'tailwind', 'demand', 'Rising vehicle sales and dispatches mean higher volumes and operating leverage.'),
      r(/(retail|domestic|passenger vehicle|pv|car|two-?wheeler|2w|cv|tractor|suv).{0,30}(sales|registrations?|demand|dispatches|volumes?).{0,25}(fall|falls|fell|drop|decline|slump|weak|slow|dip|down|subdued|muted)|inventory.{0,20}(high|build|pile|elevated|rise)|dealers?.{0,25}(stock|inventory).{0,15}(high|pile|build|elevated|glut)/, 'headwind', 'demand', 'Falling sales or high dealer inventory force production cuts and discounting.'),
      r(/(steel|aluminium|copper|rubber|commodity|input).{0,25}(prices?|costs?).{0,20}(rise|rises|surge|jump|hike|spike|climb|high)|price hikes?.{0,25}(commodity|input cost|raw material)/, 'headwind', 'prices', 'Rising commodity cost squeezes margins until price hikes catch up.'),
      r(/(steel|aluminium|copper|rubber|commodity|input).{0,25}(prices?|costs?).{0,20}(fall|falls|fell|drop|decline|ease|soften)/, 'tailwind', 'prices', 'Cheaper commodities lift margins.'),
      r(/(repo|policy) rate.{0,20}(cut|reduc|lower)|rate cut|(auto|vehicle) loans?.{0,20}(cheaper|rate cut|lower rates?)|income tax (cut|relief).{0,20}(middle class|consumers?)/, 'tailwind', 'rates', 'Cheaper credit and tax relief improve affordability of big-ticket purchases.'),
      r(/(ev|electric vehicle)s?.{0,30}(policy|subsid|mandate|incentive|import duty)|fuel (price|prices).{0,20}(hike|rise|surge|jump)/, 'mixed', 'policy', 'EV policy or fuel-price moves change the product mix; effect depends on the company\'s EV readiness.'),
      ...generic(/auto|\bcars?\b|vehicle|two-?wheeler|tractor|components?/),
    ],
  },
  {
    id: 'tyres', label: 'Tyres',
    name: /\bmrf\b|apollo tyres|\bceat\b|jk tyre|balkrishna|tyre|tire/i,
    queries: [
      '(natural rubber OR "carbon black" OR "crude oil" OR tyre OR tyres) (prices OR "anti-dumping" OR "replacement demand" OR "China tyre imports" OR "OEM demand") India',
    ],
    rules: [
      r(/(natural )?rubber.{0,25}(prices?|rate).{0,25}(rise|rises|surge|jump|hike|spike|climb|high|record)|crude.{0,20}(surge|spike|jump|rally|rises?)|carbon black.{0,20}(rise|hike|jump|surge)/, 'headwind', 'prices', 'Rubber, carbon black and crude-linked inputs are the biggest cost items for tyre makers.'),
      r(/(natural )?rubber.{0,25}(prices?|rate).{0,25}(fall|falls|fell|drop|decline|ease|slump|soften)|crude.{0,20}(fall|falls|fell|drop|slump|plunge|tumble|ease)/, 'tailwind', 'prices', 'Cheaper rubber and crude-linked inputs expand tyre-maker margins.'),
      r(/anti-?dumping.{0,30}(tyre|truck|bus radial|tire)|(china|chinese).{0,25}tyres?.{0,25}(imports?|dump|flood|duty)/, 'tailwind', 'policy', 'Duties on cheap Chinese tyre imports protect domestic pricing.'),
      r(/replacement (demand|market).{0,20}(rise|strong|pick|jump|improv|recover)|oem (demand|volumes?).{0,20}(rise|strong|pick|jump)/, 'tailwind', 'demand', 'Stronger replacement and OEM demand lifts volumes.'),
      ...generic(/tyre|tire|rubber/),
    ],
  },
  // ---------------------------------------------------------------- materials
  {
    id: 'chemicals', label: 'Specialty chemicals',
    name: /chemical|aarti ind|alkyl amines|atul\b|balaji amines|clean science|deepak nitrite|fluoro|himadri|jubilant ingrevia|laxmi organic|navin fluorine|neogen|pcbl|privi|\bsrf\b|sudarshan|supreme petrochem|anupam rasayan|aether|archean|ellenbarrie|vinati|tata chemicals|gujarat alkalies|rain industries|linde india|pidilite|swan|sudeep pharma|gnfc|epigral|tatva|specialty/i,
    industries: ['Chemicals'],
    queries: [
      '("specialty chemicals" OR chemicals OR "fluorochemicals" OR refrigerant OR "caustic soda") (China OR "anti-dumping" OR prices OR demand OR "capacity" OR tariff OR destocking) India',
    ],
    rules: [
      r(/anti-?dumping.{0,35}(china|chinese|imports?)|(china|chinese).{0,25}imports?.{0,25}(anti-?dumping|duty|duties)|(imposes?|recommends?|extends?).{0,15}anti-?dumping.{0,30}(chemical|acid|solvent|polymer|resin)/, 'tailwind', 'policy', 'Anti-dumping duties on Chinese chemical imports protect Indian producers\' pricing.'),
      r(/china.{0,45}(curbs?|cuts?|halts?|shut|closure|crackdown|environmental|production cut|export (ban|restrict|curb)|power rationing).{0,40}(chemical|plant|production|output|capacity)|chemical prices?.{0,20}(rise|rises|jump|surge|spike|climb|recover|firm)/, 'tailwind', 'china', 'Chinese production cuts or shutdowns tighten supply and lift global chemical prices.'),
      r(/china.{0,40}(dump|oversupply|glut|overcapacity|price war|cheap exports?|destock)|chemical prices?.{0,20}(fall|falls|fell|drop|slump|slide|decline|plunge|tumble|crash|weak)|(destock|destocking).{0,25}(chemical|europe|agro)/, 'headwind', 'china', 'A Chinese supply glut or customer destocking pushes down prices and volumes.'),
      r(/china plus one|china \+ ?1|(global )?(customers?|companies|firms).{0,25}(shift|move|diversif).{0,25}(from china|to india)|contract.{0,25}(long-term|multi-year).{0,30}(supply|chemical|agro|pharma)/, 'tailwind', 'demand', 'Global customers diversifying supply away from China bring contract-manufacturing and export orders to India.'),
      r(/(crude|natural gas|lng|benzene|propylene|feedstock).{0,25}(prices?).{0,20}(rise|rises|surge|jump|spike|climb|high)|feedstock.{0,20}(cost|prices?).{0,15}(rise|surge|jump)/, 'headwind', 'prices', 'Costlier crude- and gas-linked feedstock squeezes margins of chemical producers.'),
      r(/(crude|natural gas|lng|benzene|propylene|feedstock).{0,25}(prices?).{0,20}(fall|falls|fell|drop|decline|ease|slump|tumble|plunge)/, 'tailwind', 'prices', 'Cheaper feedstock lifts margins of chemical producers.'),
      r(/refrigerant|r-?32|hfc quota|fluoro.{0,20}(prices?|quota|demand)/, 'mixed', 'prices', 'Refrigerant and fluoro-chemical pricing/quotas drive this niche; check whether prices moved up or down.'),
      ...generic(/chemical|agro|\bdye|pigment/),
    ],
  },
  {
    id: 'agri', label: 'Fertilisers & agri inputs',
    name: /fertili[sz]|\bnfl\b|chambal|coromandel|paradeep|\brcf\b|rashtriya chem|national fertili|gsfc|gnfc|madhya bharat agro|\bupl\b|pi industries|rallis|sharda cropchem|sumitomo chemical|dhanuka|bayer crop|kaveri seed|godrej agrovet|agro|crop|seeds?\b/i,
    queries: [
      '(fertiliser OR fertilizer OR urea OR DAP OR "NBS subsidy" OR agrochemical OR monsoon OR "rabi sowing" OR "kharif sowing") India (subsidy OR prices OR imports OR demand OR "China export" OR sowing)',
    ],
    rules: [
      r(/monsoon.{0,25}(above|good|normal|strong|healthy|bountiful|surplus|rains? (pick|revive))|(kharif|rabi) sowing.{0,25}(rise|rises|jump|higher|record|up|surge|strong|ahead)|(reservoir|reservoirs).{0,15}(levels?).{0,15}(high|healthy|above)/, 'tailwind', 'weather', 'A good monsoon and faster sowing lift fertiliser, agrochemical and seed demand.'),
      r(/monsoon.{0,25}(deficit|weak|below|erratic|delay|poor|fails?|dry)|(drought|el ni[nñ]o)|(kharif|rabi) sowing.{0,25}(lag|lags|fall|fell|lower|slow|behind|delay)/, 'headwind', 'weather', 'A weak or erratic monsoon slows farm input demand.'),
      r(/(subsid(y|ies)|nbs|nutrient based).{0,30}(hike|rais|increase|boost|higher|approve|cabinet|lakh crore|crore)|cabinet.{0,25}(approves?|clears?).{0,25}(subsid|nbs|fertili)/, 'tailwind', 'policy', 'Higher fertiliser subsidy rates support realisations and reduce subsidy-payment risk.'),
      r(/subsid(y|ies).{0,25}(cut|reduc|delay|pending|dues|arrears|outstanding)|fertili[sz]er subsidy.{0,15}(delay|pending|dues)/, 'headwind', 'credit', 'Subsidy cuts or delayed payments stretch working capital for fertiliser makers.'),
      r(/china.{0,35}(curbs?|restrict|halt|ban|suspend|limit|export (curbs?|ban|restrict|quota)).{0,30}(urea|dap|phosphate|fertili|agro)/, 'mixed', 'china', 'Chinese export curbs tighten global fertiliser supply — costlier for importers/blenders, supportive for domestic producers\' pricing.'),
      r(/(dap|urea|phosphoric acid|ammonia|potash).{0,25}(prices?).{0,25}(rise|rises|surge|jump|spike|climb|high)|(dap|urea) (import )?prices?.{0,15}(up|rise|jump|surge)/, 'mixed', 'prices', 'Costlier fertiliser raw materials raise input cost; pass-through is partial under subsidy/MRP controls.'),
      r(/(natural gas|lng|gas).{0,25}(prices?).{0,20}(rise|rises|surge|jump|spike|climb|hike)/, 'headwind', 'prices', 'Gas is the main feedstock for urea and ammonia; costlier gas squeezes margins.'),
      r(/agro-?chemicals?.{0,30}(china|prices?|destock|demand|export).{0,20}(recover|rise|improv|pick|firm|rebound)|(brazil|latin america).{0,25}(agro|crop protection).{0,20}(demand|recover|rebound)/, 'tailwind', 'demand', 'A recovery in agrochemical pricing or export demand lifts crop-protection makers.'),
      ...generic(/agri|farm|fertili|crop|seed/),
    ],
  },
  {
    id: 'steel', label: 'Steel & iron ore',
    name: /steel|ispat|jindal stainless|\bsail\b|\bjsw steel|tata steel|nmdc|moil|sandur|godawari|shyam metalics|usha martin|jai balaji|sarda energy|lloyds metals|sg mart|welspun corp|jindal saw|ratnamani|apl apollo|gallantt|jayaswal|kalyani steel|mishra dhatu|electrosteel/i,
    queries: [
      'steel (safeguard duty OR "anti-dumping" OR "China steel exports" OR "iron ore" OR "coking coal" OR "steel prices" OR CBAM OR tariffs) India',
    ],
    rules: [
      r(/safeguard duty|anti-?dumping.{0,35}(steel|hr|cr|coil|wire rod|stainless)|(steel|hr coil|stainless).{0,30}(import duty|duty on imports?)|(minimum import price|\bmip\b)/, 'tailwind', 'policy', 'Safeguard or anti-dumping duties on imported steel protect domestic prices and volumes.'),
      r(/china.{0,40}(steel).{0,40}(exports?|dump|glut|oversupply|surge|flood|record)|steel imports?.{0,20}(surge|jump|rise|record|flood|cheap)|(cheap|dumped) (steel )?imports?/, 'headwind', 'china', 'A flood of cheap Chinese steel exports pressures Indian steel prices and margins.'),
      r(/china.{0,40}(steel).{0,40}(production cut|output cut|curb|cuts?|stimulus|demand (rise|revive|recover))|china.{0,25}stimulus.{0,30}(property|infra|steel|demand)/, 'tailwind', 'china', 'Chinese output curbs or stimulus tighten the global steel balance and lift prices.'),
      r(/steel prices?.{0,25}(rise|rises|hike|jump|surge|firm|recover|climb|up)|(hr|hot-?rolled|rebar|hrc).{0,20}(prices?).{0,15}(rise|rises|hike|jump|firm|recover|up)/, 'tailwind', 'prices', 'Rising steel prices lift realisations and margins.'),
      r(/steel prices?.{0,25}(fall|falls|fell|drop|decline|slump|slide|cut|tumble|soften|weak)|(hr|hot-?rolled|rebar|hrc).{0,20}(prices?).{0,15}(fall|falls|fell|drop|decline|slump|cut)/, 'headwind', 'prices', 'Falling steel prices squeeze realisations and margins.'),
      r(/coking coal.{0,30}(prices?).{0,20}(rise|rises|surge|jump|spike|climb|high)|coking coal.{0,20}(shortage|supply)/, 'headwind', 'prices', 'Coking coal is the largest input cost for blast-furnace steel; price spikes hit margins.'),
      r(/coking coal.{0,30}(prices?).{0,20}(fall|falls|fell|drop|decline|slump|ease|soften|low)/, 'tailwind', 'prices', 'Cheaper coking coal lifts blast-furnace steel margins.'),
      r(/iron ore.{0,30}(prices?).{0,20}(rise|rises|surge|jump|spike|high|climb|auction)|(iron ore).{0,25}(e-?auction|premium).{0,15}(rise|jump|high)/, 'mixed', 'prices', 'Higher iron-ore prices help miners but raise input cost for non-integrated steelmakers.'),
      r(/cbam|carbon border.{0,25}(tax|adjust|levy)|eu.{0,20}(steel|safeguard).{0,30}(quota|duty|tariff|cut)/, 'headwind', 'trade', 'EU carbon-border and steel-quota rules raise the cost of exporting to Europe.'),
      r(/infra(structure)?.{0,20}(spend|capex|push|demand).{0,20}(steel|rise|boost)|steel demand.{0,20}(rise|rises|jump|strong|record|grow|robust)/, 'tailwind', 'demand', 'Strong infrastructure and construction demand supports steel volumes.'),
    ],
  },
  {
    id: 'nonferrous', label: 'Aluminium, copper & zinc',
    name: /hindalco|national aluminium|\bnalco\b|vedanta|hindustan (copper|zinc)|gravita|jain resource|ashapura|gmdc|sarda energy|lloyds enterprises|adani enterprises/i,
    queries: [
      '(aluminium OR copper OR zinc OR LME) (prices OR China OR tariff OR supply OR demand OR "smelter" OR stocks) metals',
    ],
    rules: [
      r(/(aluminium|aluminum|copper|zinc|lme|base metals?).{0,30}(record|all-time|surge|jump|rally|climb|soar|hits?|rise|rises|gain|high)/, 'tailwind', 'prices', 'Higher LME metal prices feed straight into realisations and EBITDA for producers.'),
      r(/(aluminium|aluminum|copper|zinc|lme|base metals?).{0,30}(fall|falls|fell|drop|slump|slide|plunge|tumble|decline|slip|low)/, 'headwind', 'prices', 'Falling LME metal prices cut realisations and EBITDA for producers.'),
      r(/china.{0,40}(smelter|capacity|cap|output|production|export).{0,30}(curb|cut|limit|cap|halt|restrict|ban|quota|tax)|china.{0,25}(stimulus|demand).{0,20}(metals?|copper|aluminium)/, 'tailwind', 'china', 'Chinese capacity caps or export curbs tighten global supply; stimulus lifts demand.'),
      r(/(us|u\.s\.|trump).{0,30}(tariffs?|duty|duties|levy|section 232).{0,30}(aluminium|aluminum|copper|metals?)|(aluminium|aluminum|copper).{0,20}(us tariffs?)/, 'mixed', 'trade', 'US metal tariffs reshuffle trade flows and regional premiums: helps domestic US-price premiums, hurts exporters into the US.'),
      r(/(power|coal|energy|electricity).{0,25}(costs?|prices?).{0,15}(rise|jump|surge|spike|hike)|(alumina|caustic soda|coke).{0,20}(prices?).{0,15}(rise|jump|surge|spike)/, 'headwind', 'prices', 'Aluminium and zinc smelting are power- and input-intensive; cost spikes hit margins.'),
      r(/dollar.{0,15}(weak|falls|slides|slumps)|rupee.{0,20}(falls|weak|slides|record low)/, 'mixed', 'currency', 'Currency moves affect LME-linked realisations in rupee terms and dollar-based costs.'),
    ],
  },
  {
    id: 'cement', label: 'Cement',
    name: /cement|\bacc\b|ambuja|ultratech|shree cement|dalmia bharat|jk cement|ramco cements|nuvoco|india cements|birla corporation|jsw cement|grasim/i,
    industries: ['Construction Materials'],
    queries: [
      'cement (prices OR demand OR "pet coke" OR capacity OR "price hike" OR "infrastructure spending" OR monsoon OR GST OR "acquisition") India',
    ],
    rules: [
      r(/(price hikes?|hikes?).{0,40}(resist|roll ?back|fail|fizzle|stall|pushback|not (stick|hold)|withdrawn)|cement.{0,25}(price hikes?).{0,25}(resist|roll ?back|fail|fizzle|stall|pushback)/, 'headwind', 'prices', 'Price hikes that meet resistance or get rolled back leave margins exposed to cost inflation.'),
      r(/cement.{0,25}(prices?|rates?).{0,25}(hike|rise|rises|up|increase|firm|surge|jump|climb)|(price hikes?|hikes? prices?).{0,20}cement|dealers?.{0,20}cement.{0,15}(prices?).{0,10}(rise|hike|up)/, 'tailwind', 'prices', 'Higher cement prices lift realisations and margins for producers.'),
      r(/cement.{0,25}(prices?|rates?).{0,25}(cut|fall|falls|fell|drop|decline|slump|weak|slide|soften|slash)|(price war|price cuts?).{0,20}cement|cement (demand|volumes?).{0,20}(weak|slow|fall|falls|drop|decline|muted|subdued|sluggish)/, 'headwind', 'prices', 'Price cuts or weak cement demand squeeze realisations and volumes.'),
      r(/pet ?coke.{0,25}(prices?|costs?).{0,20}(rise|rises|surge|jump|spike|high|climb)|(coal|diesel|fuel|power).{0,20}(costs?|prices?).{0,20}(rise|surge|jump|spike|hike)/, 'headwind', 'prices', 'Pet coke, coal and diesel are the big cost items for cement; spikes hurt margins.'),
      r(/pet ?coke.{0,25}(prices?|costs?).{0,20}(fall|falls|fell|drop|decline|ease|slump|soften|low)|(coal|diesel|fuel).{0,20}(prices?).{0,20}(fall|fell|drop|decline|ease|soften)/, 'tailwind', 'prices', 'Cheaper pet coke and fuel expand cement margins.'),
      r(/gst.{0,30}(cement).{0,20}(cut|reduc|lower)|cement.{0,25}gst.{0,15}(cut|reduc|lower|18)/, 'tailwind', 'policy', 'A GST cut on cement lowers the price to consumers and supports volumes.'),
      r(/(housing|infra(structure)?|construction|road|highway|government).{0,30}(spend|demand|capex|push|activity|boom|pick).{0,20}(rise|rises|surge|jump|strong|pick|boost|higher|record|up)|cement (demand|volumes?).{0,20}(rise|rises|surge|jump|strong|record|pick|robust)/, 'tailwind', 'demand', 'Housing and infrastructure activity is what drives cement volumes.'),
      r(/monsoon.{0,25}(early|heavy|excess|delay|disrupt|washout|impact|hit)|(heavy|excess|unseasonal) rain.{0,20}(construction|demand|cement)/, 'headwind', 'weather', 'Heavy or early monsoon rains slow construction and cement offtake.'),
      r(/capacity (addition|expansion|glut|overhang)|acquir(e|es|ed|ition).{0,25}cement|(merger|takeover).{0,20}cement/, 'mixed', 'supply', 'Capacity additions can weigh on pricing; M&A can consolidate the market — read the detail.'),
    ],
  },
  {
    id: 'paints', label: 'Paints & building materials',
    name: /asian paints|berger|kansai|indigo paints|akzo|pidilite|astral|supreme industries|finolex industries|kajaria|cera sanitary|apl apollo|somany|hindware|century plyboard|greenply|stylam|sheela foam|prince pipes|nilkamal|responsive industries|plastic|tiles|ceramic|sanitary/i,
    queries: [
      '(paints OR "crude oil" OR "titanium dioxide" OR TiO2 OR "PVC" OR "anti-dumping" OR "ceramic tiles" OR "gas prices" OR plywood OR "pipes") India (prices OR demand OR duty OR competition OR "Birla Opus")',
    ],
    rules: [
      r(/crude.{0,20}(fall|falls|fell|drop|slump|decline|plunge|tumble|slide|ease|weak)|oil prices?.{0,15}(fall|falls|fell|drop|slump|decline|plunge|tumble|slide|ease)|(titanium dioxide|tio2|vam|pvc).{0,25}(prices?).{0,20}(fall|fell|drop|decline|slump|ease|soften)/, 'tailwind', 'prices', 'Paints, pipes and adhesives run on crude-linked inputs (TiO2, VAM, PVC resin); cheaper inputs widen margins.'),
      r(/crude.{0,25}(surge|spike|jump|rally|rise|rises|climb|crosses|tops|elevated|above \$)|oil prices?.{0,15}(surge|spike|jump|rally|rise|rises|climb)|(titanium dioxide|tio2|vam|pvc).{0,25}(prices?).{0,20}(rise|rises|jump|surge|spike|hike)/, 'headwind', 'prices', 'Crude-linked input costs (TiO2, VAM, PVC resin) rise with oil and squeeze margins until price hikes follow.'),
      r(/(cci|competition commission|antitrust).{0,45}(probe|inquiry|investigat|complaint)|(probe|inquiry|investigat).{0,30}(cci|antitrust|competition)/, 'headwind', 'regulatory', 'An antitrust probe adds legal risk and can restrict pricing and dealer practices.'),
      r(/birla opus|(birla|jsw|grasim|new entrants?|rivals?).{0,45}(paints?|decorative)|(paints?|decorative).{0,60}(competition|price war|discount|intensif|rivals?|new entrants?)|competition.{0,30}(paints?|decorative)/, 'headwind', 'competition', 'New large entrants and price competition weigh on incumbents\' volumes and margins.'),
      r(/(paint|paints|paintmakers?|paint makers?|asian paints|berger|kansai).{0,60}(price hikes?|hike prices|raise prices|hiking prices)|(price hikes?).{0,40}(paint|paints|paintmakers?)/, 'mixed', 'prices', 'Price hikes help recover input-cost inflation, but weigh on volumes if demand is soft.'),
      r(/anti-?dumping.{0,30}(pvc|resin|tiles?|ceramic|plywood|laminate|glass)|(pvc|resin).{0,20}(anti-?dumping|duty)/, 'mixed', 'policy', 'Duties on imported PVC/tiles protect some domestic producers but raise input cost for pipe and fittings makers.'),
      r(/(gas|lng).{0,25}(prices?).{0,20}(fall|falls|fell|drop|decline|cut|ease|soften)|(morbi).{0,25}(recover|demand|pick|boost)/, 'tailwind', 'prices', 'Cheaper gas lowers ceramic-tile production cost.'),
      r(/(decorative|paint|housing|real estate|home).{0,25}(demand).{0,20}(rise|rises|recover|improv|pick|strong|rebound|revive)|(repainting|festive).{0,20}(demand|season).{0,15}(strong|pick|good|rise)/, 'tailwind', 'demand', 'Housing activity and festive repainting demand lift paint and building-material volumes.'),
      r(/(decorative|paint|housing|real estate|home).{0,25}(demand).{0,20}(weak|slow|fall|falls|drop|decline|muted|subdued|soft)|(unseasonal|heavy|excess) rain.{0,25}(paint|demand|construction)/, 'headwind', 'demand', 'Weak housing or rain-hit construction activity slows paint and building-material demand.'),
    ],
  },
  // ---------------------------------------------------------------- energy / oil & gas / coal
  {
    id: 'omc', label: 'Oil marketing & refining',
    name: /bharat petroleum|\bbpcl\b|hindustan petroleum|\bhpcl\b|indian oil|\biocl\b|mangalore refinery|\bmrpl\b|chennai petroleum|\bcpcl\b|reliance industries|nayara|hpcl|castrol|petrochem|refiner/i,
    queries: [
      '(crude oil OR Brent OR "fuel prices" OR "under-recovery" OR "refining margins" OR GRM OR "Russian oil" OR "windfall tax" OR "excise duty") India (refiners OR OMCs OR BPCL OR IOC OR HPCL OR Reliance)',
    ],
    rules: [
      r(/(crude|brent|oil).{0,30}(fall|falls|fell|drop|slump|plunge|tumble|slide|lowest|decline|ease|eases|cools?|dips?|retreats?|slips?|softens?|pulls? back|sinks?)|oil prices?.{0,20}(fall|falls|fell|drop|slump|plunge|tumble|slide|ease|dip|retreat|slip)/, 'tailwind', 'prices', 'Lower crude widens marketing margins for fuel retailers (retail prices are sticky) and cuts input cost.'),
      r(/(crude|brent|oil).{0,30}(surge|spike|jump|rally|soar|rise|rises|climb|crosses|tops? \$|above \$|hits \$|record high|multi-?year high)|oil prices?.{0,20}(surge|spike|jump|rally|soar|rise|rises|climb)/, 'headwind', 'prices', 'Higher crude squeezes marketing margins or triggers under-recoveries if retail prices are not raised.'),
      r(/(grm|refining margins?|gross refining margin).{0,25}(rise|rises|surge|jump|high|strong|improv|expan|record|climb)|diesel (cracks?|margins?).{0,15}(rise|surge|jump|high|strong)/, 'tailwind', 'prices', 'Strong refining margins (GRMs) are the core earnings driver for refiners.'),
      r(/(grm|refining margins?|gross refining margin).{0,25}(fall|falls|fell|drop|decline|weak|slump|compress|low|narrow)|diesel (cracks?|margins?).{0,15}(fall|drop|weak|narrow)/, 'headwind', 'prices', 'Weak refining margins directly cut refiner earnings.'),
      r(/russian (oil|crude).{0,40}(sanction|penalt|tariff|ban|curb|cut|halt|stop|discount.{0,10}(narrow|shrink|fall))|(sanction|penalt|tariff).{0,30}russia.{0,25}(oil|crude|india|refiners?)|(us|trump).{0,20}(tariffs?|penalt).{0,25}russian oil/, 'headwind', 'geopolitics', 'Sanctions or penalties on Russian crude can raise import cost or disrupt discounted supply for Indian refiners.'),
      r(/russian (oil|crude).{0,25}discount.{0,15}(widen|rise|increase)|(windfall|special additional excise).{0,20}(tax|duty).{0,20}(scrap|cut|remov|withdr)/, 'tailwind', 'policy', 'Wider Russian-oil discounts or scrapped windfall levies improve refiner economics.'),
      r(/(windfall|special additional excise).{0,20}(tax|duty).{0,15}(impos|levy|hike|rais|reintroduc)|excise duty.{0,20}(hike|rais|increase)/, 'headwind', 'policy', 'New windfall levies or excise hikes take away part of refining/marketing profit.'),
      r(/(petrol|diesel|lpg).{0,25}(prices?).{0,20}(cut|reduc|lower|hike|rais|increase|unchanged|freeze)|lpg.{0,20}(under-?recover|subsid|compensat)/, 'mixed', 'policy', 'Retail fuel-price decisions and LPG compensation decide whether OMCs keep the margin windfall from cheaper crude.'),
    ],
  },
  {
    id: 'upstream', label: 'Oil & gas producers, coal',
    name: /oil & natural gas|\bongc\b|oil india|coal india|bharat coking|vedanta oil|cairn|hindustan oil|selan|gujarat state petronet|\bnlc\b/i,
    queries: [
      '(crude oil OR Brent OR "gas price" OR "APM" OR "windfall tax" OR "coal production" OR "coal e-auction" OR "OPEC") India (ONGC OR "Oil India" OR "Coal India" OR production OR prices OR policy)',
    ],
    rules: [
      r(/(crude|brent|oil).{0,30}(fall|falls|fell|drop|slump|plunge|tumble|slide|lowest|decline|dips?|retreats?|slips?|softens?|eases|pulls? back|sinks?)|oil prices?.{0,20}(fall|falls|fell|drop|slump|plunge|tumble|slide|dip|retreat|slip)|opec.{0,30}(raise|hike|boost|increase|ramp).{0,20}(output|production|supply)/, 'headwind', 'prices', 'Lower crude prices cut realisations and profit for producers.'),
      r(/(crude|brent|oil).{0,30}(surge|spike|jump|rally|soar|rise|rises|climb|crosses|tops? \$|above \$|hits \$|record high|multi-?year high)|oil prices?.{0,20}(surge|spike|jump|rally|soar|rise|rises|climb)|opec.{0,30}(cut|curb|reduce|extend).{0,20}(output|production|supply)/, 'tailwind', 'prices', 'Higher crude prices lift realisations for producers (subject to any windfall levy).'),
      r(/(windfall|special additional excise|sae).{0,25}(tax|duty|levy).{0,20}(impos|hike|rais|reintroduc|levy)|(royalty|cess).{0,20}(hike|rais|increase)/, 'headwind', 'policy', 'Windfall taxes or higher royalties claw back part of the upside from higher prices.'),
      r(/(windfall|special additional excise|sae).{0,25}(tax|duty|levy).{0,20}(scrap|cut|remov|withdr|abolish|reduc)|gas price.{0,20}(hike|rais|increase|ceiling)|apm.{0,20}(price|gas).{0,15}(hike|rais|increase|floor)|new well gas.{0,20}(price|premium)/, 'tailwind', 'policy', 'Scrapping windfall levies or raising administered gas prices lifts producer earnings.'),
      r(/coal.{0,30}(production|output|offtake|despatch|dispatch|supply).{0,25}(rise|rises|jump|record|surge|grow|high|up)|coal e-?auction.{0,25}(premium|prices?).{0,15}(rise|jump|surge|high|up)|power (demand|sector).{0,20}coal.{0,20}(demand|offtake)/, 'tailwind', 'demand', 'Higher coal offtake and e-auction premiums support volumes and realisations for coal miners.'),
      r(/coal.{0,30}(production|output|offtake|despatch|dispatch).{0,25}(fall|falls|fell|drop|decline|slump|weak|slow|dip)|coal stocks?.{0,20}(pile|build|high|surplus)|(renewables?|solar).{0,25}(displace|cut|reduc).{0,20}coal/, 'headwind', 'demand', 'Weak coal offtake or rising pithead stocks reduce volumes and pricing power.'),
      r(/(discovery|discovers?|new find|oil strike|gas strike).{0,30}(oil|gas|hydrocarbon|basin|block)|(oil|gas) (discovery|find)|(bid round|openacreage|oalp|exploration).{0,20}(block|award|licen[cs]e|launch)/, 'tailwind', 'supply', 'New discoveries or exploration blocks extend the production pipeline.'),
    ],
  },
  {
    id: 'gasutil', label: 'Gas distribution & LNG',
    name: /gail|petronet|indraprastha|mahanagar gas|adani total gas|gujarat gas|gspl|gujarat state petronet|aegis|\bigl\b|\bmgl\b|lng/i,
    queries: [
      '(LNG OR "natural gas" OR CNG OR "city gas" OR "gas allocation" OR APM OR "Qatar LNG") India (prices OR allocation OR demand OR pipeline OR terminal OR "CGD")',
    ],
    rules: [
      r(/(lng|spot lng|natural gas).{0,25}(prices?).{0,20}(fall|falls|fell|drop|slump|decline|ease|soften|low|plunge|tumble)|gas.{0,15}(glut|oversupply|surplus)/, 'tailwind', 'prices', 'Cheaper LNG lowers gas-sourcing cost for distributors and lifts industrial/CNG demand for importers.'),
      r(/(lng|spot lng|natural gas).{0,25}(prices?).{0,20}(rise|rises|surge|jump|spike|climb|high|soar)|gas supply.{0,20}(cut|disrupt|shortage|curtail)|(qatar|us).{0,20}lng.{0,20}(disrupt|halt|outage|force majeure)/, 'headwind', 'prices', 'Costlier or disrupted LNG squeezes distributors\' margins and demand.'),
      r(/apm gas.{0,25}(allocation|supply).{0,20}(cut|reduc|lower|slash|curtail)|(cut|reduc|lower|slash|curtail).{0,20}(cng|city gas).{0,15}(allocation|supply|apm)|apm.{0,20}(cut|cuts)/, 'headwind', 'supply', 'Cuts in cheap administered (APM) gas allocation force city-gas distributors to buy costlier gas.'),
      r(/(cng|png).{0,25}(price|prices).{0,20}(cut|reduc|lower|slash)|(pipeline|terminal).{0,25}(commission|inaugurat|start|expan|approve|capacity)|regasification.{0,20}(capacity|terminal|expan)|gas grid.{0,20}(expan|approve|tariff)|(unified|pipeline) tariff.{0,15}(cut|reduc|lower|revis)/, 'mixed', 'policy', 'Pipeline/terminal and tariff decisions change volumes and allowed returns; read the detail.'),
      r(/cng.{0,25}(demand|sales|volumes?).{0,20}(rise|rises|surge|jump|record|grow|strong)|(vehicle|auto).{0,15}cng.{0,25}(record|rise|surge)/, 'tailwind', 'demand', 'Rising CNG and PNG volumes lift distributors\' throughput.'),
    ],
  },
  // ---------------------------------------------------------------- consumer
  {
    id: 'fmcg', label: 'FMCG & packaged foods',
    name: /hindustan unilever|\bitc\b|nestle|britannia|dabur|marico|colgate|godrej consumer|tata consumer|emami|gillette|jyothy|bajaj consumer|honasa|patanjali|varun beverages|zydus wellness|mrs\.? bectors|kwality wall|heritage foods|milky mist|manorama|doms|cupid|cc?l products|avanti feeds|awl agri|\blt foods|\bkrbl\b|foods?\b|consumer/i,
    industries: ['Fast Moving Consumer Goods'],
    queries: [
      'FMCG India (rural demand OR GST OR inflation OR "palm oil" OR commodity OR "price hike" OR "volume growth" OR "quick commerce" OR "income tax") (demand OR prices OR costs OR outlook)',
    ],
    rules: [
      r(/gst.{0,30}(cut|reduc|lower|slash|rationali|rate).{0,40}(fmcg|biscuits?|soaps?|packaged|food|everyday|essentials?|hair oil|toothpaste|daily)|(fmcg|consumer goods).{0,25}gst.{0,15}(cut|reduc|lower|relief|benefit)|income tax (cut|relief).{0,25}(consum|middle class|demand|spending)|8th pay commission/, 'tailwind', 'policy', 'GST or income-tax relief leaves consumers with more money and makes staples cheaper, lifting volumes.'),
      r(/rural (demand|consumption).{0,25}(recover|rise|pick|revive|improv|strong|rebound|uptick|jump|outpac)|(urban|consumption) (demand).{0,20}(recover|rise|pick|revive|improv|strong|rebound)|volume growth.{0,20}(pick|rise|improv|recover|strong|return)/, 'tailwind', 'demand', 'A pick-up in rural or urban demand lifts volume growth, the key driver for staples.'),
      r(/(urban|rural|consumption|fmcg) (demand|slowdown).{0,25}(weak|slow|subdued|muted|soft|fall|decline|dip|sluggish|cool)|volume growth.{0,20}(weak|slow|muted|fall|decline|dip|subdued|soft)|(slowdown|weak demand).{0,20}(fmcg|consumer|staples?)/, 'headwind', 'demand', 'Weak consumption and volume growth compress staples\' growth and operating leverage.'),
      r(/(palm oil|edible oil|wheat|sugar|milk|coffee|cocoa|tea|packaging|crude|commodity|raw material|input).{0,25}(prices?|costs?|inflation).{0,20}(rise|rises|surge|jump|spike|climb|hike|high|soar|record|inflation)|commodity inflation/, 'headwind', 'prices', 'Rising edible-oil, milk, cocoa, coffee or packaging cost squeezes gross margins until price hikes catch up.'),
      r(/(palm oil|edible oil|wheat|sugar|milk|coffee|cocoa|tea|packaging|crude|commodity|raw material|input).{0,25}(prices?|costs?).{0,20}(fall|falls|fell|drop|decline|ease|softens?|slump|cool|relief)|commodity.{0,15}(relief|deflation|cooling)/, 'tailwind', 'prices', 'Cooling input costs widen gross margins.'),
      r(/(palm oil|edible oil|vegetable oil).{0,35}(import )?duty.{0,20}(cut|reduc|lower|hike|rais|increase)|(import )?duty.{0,20}(edible oil|palm oil).{0,15}(cut|reduc|lower|hike|rais|increase)/, 'mixed', 'policy', 'Edible-oil import duty changes move input cost for oil-using FMCG and margins for domestic oil processors.'),
      r(/quick commerce.{0,35}(discount|pricing|price war|compet|channel|margin|distributor)|(distributors?).{0,20}(protest|boycott|strike)/, 'mixed', 'competition', 'Channel shifts toward quick commerce change pricing, margins and distributor relationships.'),
      r(/monsoon.{0,25}(above|good|normal|strong|healthy|bountiful|surplus)/, 'tailwind', 'weather', 'A good monsoon lifts rural incomes and demand for staples.'),
      r(/monsoon.{0,25}(deficit|weak|below|erratic|delay|poor|fails?|dry)|(drought|el ni[nñ]o)/, 'headwind', 'weather', 'A weak monsoon hits rural incomes and demand for staples.'),
      ...generic(/food|agri|processed|rice|\btea\b|spices|marine|seafood/),
    ],
  },
  {
    id: 'sugar', label: 'Sugar & ethanol',
    name: /sugar|chini|balrampur|renuka|triveni engineering|dalmia bharat sugar|dhampur|praj|e\.?i\.?d\.? parry|bannari|dwarikesh|uttam|avadh|kothari|ethanol|distill|gulshan/i,
    queries: [
      '(sugar OR ethanol OR sugarcane) India (MSP OR export OR FRP OR "ethanol blending" OR "sugar prices" OR ban OR duty OR "ethanol procurement" OR imports)',
    ],
    rules: [
      r(/ethanol.{0,40}(price|prices|procurement|blending|diversion|allocation|target|tender).{0,30}(hike|rais|increase|boost|higher|raise|approve|expand|more)|(increase|hike|raise|boost|higher).{0,25}ethanol.{0,15}(price|blending|procurement|diversion|allocation)/, 'tailwind', 'policy', 'Higher ethanol prices, blending targets or allocation lift distillery volumes and sugar-mill profitability.'),
      r(/sugar.{0,25}(export).{0,25}(allow|permit|quota|lift|remove|resume|open|approve|extend)|(allow|permit|lift).{0,25}sugar.{0,10}export|sugar.{0,25}(msp|minimum selling price).{0,20}(hike|rais|increase|higher)/, 'tailwind', 'policy', 'Sugar exports or a higher minimum selling price support domestic sugar realisations.'),
      r(/sugar.{0,25}(export).{0,20}(ban|restrict|curb|halt|stop|prohibit)|stock limits?.{0,15}sugar|(duty-?free|cheap|raw sugar).{0,20}imports?/, 'headwind', 'policy', 'Export curbs, stock limits or duty-free imports weigh on domestic sugar realisations.'),
      r(/sugar.{0,25}(prices?).{0,20}(fall|falls|fell|drop|slump|weak|decline|slide|tumble)/, 'headwind', 'prices', 'Falling sugar prices compress realisations and margins.'),
      r(/sugar.{0,25}(prices?).{0,20}(rise|rises|surge|jump|rally|climb|firm|soar|high)/, 'tailwind', 'prices', 'Rising sugar prices lift realisations and margins.'),
      r(/(frp|fair and remunerative price).{0,25}(hike|rais|increase|higher|boost)|cane (price|prices).{0,20}(hike|rais|increase|higher|sap)/, 'headwind', 'prices', 'A higher cane FRP raises the mills\' biggest input cost unless sugar prices rise too.'),
      r(/(cane|sugarcane|sugar).{0,25}(output|production|crop|yield).{0,20}(fall|falls|fell|drop|decline|lower|weak|shortfall|poor)|(sugar|cane).{0,15}(output|production).{0,15}(estimate|forecast).{0,15}(cut|lower|downgrad)/, 'mixed', 'supply', 'A smaller cane crop supports sugar prices but cuts crushing volumes; effect depends on the mill.'),
    ],
  },
  {
    id: 'ricefood', label: 'Rice, edible oil & agri-foods',
    name: /\bkrbl\b|lt foods|kohinoor|gokul agro|adani wilmar|awl agri|ruchi soya|patanjali foods|gujarat ambuja exports|emami agro|avanti feeds|godrej agrovet|kaveri seed|rice|basmati|edible|agri business|oilseed/i,
    queries: [
      '(basmati OR "rice exports" OR "edible oil" OR "palm oil" OR "import duty on edible oil" OR "export ban" OR "MSP" OR "shrimp exports") India (export OR duty OR prices OR ban OR demand OR US OR Iran)',
    ],
    rules: [
      r(/basmati.{0,30}(export|exports).{0,25}(rise|jump|surge|record|high|grow|strong|resume|boost)|(iran|saudi|us).{0,20}basmati.{0,20}(demand|orders?|payment|resume|clear)|higher realisations?.{0,25}basmati|rice.{0,20}export.{0,20}(ban|curbs?|restrictions?).{0,15}(lift|remove|eas|scrap|relax|withdraw)|(lift|remove|eas|scrap|relax|withdraw).{0,20}(rice|basmati).{0,15}(export )?(ban|curbs?|duty|restrictions?)/, 'tailwind', 'demand', 'Stronger basmati/rice exports or lifted export curbs support volumes and realisations.'),
      r(/rice.{0,20}export.{0,20}(ban|curbs?|restrict|duty|mep).{0,15}(imposed|impose|hike|rais|introduc|extend)|basmati.{0,25}(exports?).{0,15}(fall|drop|decline|halt|stuck|curb)|(iran|middle east).{0,30}(payment|war|tension|shipment).{0,25}(basmati|rice)/, 'headwind', 'trade', 'Export curbs or payment/geopolitical disruptions in key basmati markets hit volumes.'),
      r(/(edible|vegetable|palm|soy|sunflower)\w* oil.{0,35}(import )?duty.{0,20}(cut|reduc|lower|hike|rais|increase)|(import )?duty.{0,20}(edible oil|palm oil).{0,15}(cut|reduc|lower|hike|rais|increase)/, 'mixed', 'policy', 'Edible-oil import duty changes help refiners or crushers depending on direction; read the detail.'),
      r(/(palm|soy|sunflower|edible|vegetable)\w* oil.{0,25}prices?.{0,20}(rise|rises|surge|jump|spike|climb|soar|high)/, 'mixed', 'prices', 'Rising edible-oil prices lift crushers\' realisations but raise input cost for refiners and FMCG users.'),
      r(/(palm|soy|sunflower|edible|vegetable)\w* oil.{0,25}prices?.{0,20}(fall|falls|fell|drop|slump|decline|slide|ease|soften)/, 'mixed', 'prices', 'Falling edible-oil prices help refiners and FMCG users but squeeze crushers\' realisations.'),
      r(/(us|u\.s\.|trump).{0,40}(tariffs?|duty|duties).{0,40}(shrimp|seafood|rice|basmati|spices|tea|marine)|(shrimp|seafood|marine).{0,30}(us tariffs?|export.{0,15}hit)/, 'headwind', 'trade', 'US tariffs on Indian shrimp, rice or agri-exports hit volumes and pricing.'),
      r(/monsoon.{0,25}(above|good|normal|strong|healthy|bountiful|surplus)|(kharif|rabi).{0,20}(sowing|output|crop).{0,20}(rise|record|higher|strong|up)/, 'tailwind', 'weather', 'A good monsoon and crop output lift farm-linked volumes and keep raw-material cost in check.'),
      r(/monsoon.{0,25}(deficit|weak|below|erratic|delay|poor|fails?|dry)|(drought|el ni[nñ]o)|(crop|harvest).{0,20}(loss|damage|hit|fall|decline)/, 'headwind', 'weather', 'A weak monsoon or crop damage raises raw-material cost and can cut volumes.'),
    ],
  },
  {
    id: 'alcobev', label: 'Alcoholic beverages',
    name: /united spirits|united breweries|radico|tilaknagar|allied blenders|globus spirits|sula|pernod|abd|breweries|distiller|spirits/i,
    queries: [
      '(liquor OR IMFL OR alcohol OR spirits OR whisky OR "Scotch" OR "excise policy") India (duty OR FTA OR prices OR demand OR "state excise" OR "barley" OR "glass prices")',
    ],
    rules: [
      r(/(india).{0,20}(uk|eu|european union|efta).{0,25}(fta|free trade|trade deal|trade pact).{0,40}(scotch|whisky|whiskey|spirits|liquor|alcohol|duty)|scotch.{0,30}(duty|tariff).{0,20}(cut|slash|reduc|halve|lower)|(whisky|whiskey|liquor).{0,30}(import duty|tariff).{0,15}(cut|slash|reduc|lower)/, 'headwind', 'trade', 'Lower duties on imported Scotch/spirits under FTAs raise competition for domestic premium whisky brands.'),
      r(/(state|delhi|maharashtra|karnataka|up|tamil nadu|andhra|telangana|punjab).{0,25}excise (policy|duty).{0,25}(hike|rais|increase|change|new)|(excise|liquor) (policy|duty|tax).{0,20}(hike|rais|increase|changes?|new)|liquor (prices?|rates?).{0,15}(hike|rais|rise|increase)/, 'mixed', 'regulatory', 'State excise policy decides pricing, distribution margins and volumes; direction depends on the change.'),
      r(/(premiumi[sz]ation|premium (whisky|liquor|spirits|segment)).{0,30}(rise|surge|boom|grow|strong|jump|record)|(prestige|premium) (& above|and above).{0,20}(growth|volume|grow|strong)/, 'tailwind', 'demand', 'Premiumisation lifts price/mix and margins.'),
      r(/(barley|grain|maize|molasses|glass|packaging|bottles?|ena|extra neutral alcohol).{0,25}(prices?|costs?).{0,20}(rise|rises|surge|jump|spike|hike|climb|high)/, 'headwind', 'prices', 'Barley, glass and neutral-alcohol cost spikes squeeze liquor makers\' margins.'),
      r(/(alcohol|liquor|beer|spirits).{0,25}(sales|demand|volumes?).{0,20}(rise|rises|surge|jump|record|strong|grow|growth|pick)|summer.{0,15}beer.{0,15}(demand|sales|surge)/, 'tailwind', 'demand', 'Rising liquor and beer volumes lift earnings.'),
    ],
  },
  {
    id: 'retail', label: 'Retail, apparel & restaurants',
    name: /trent|avenue supermarts|dmart|aditya birla fashion|abfrl|arvind fashions|vishal mega|v-?mart|v2 retail|vedant fashions|electronics mart|aditya vision|bata|relaxo|campus|metro brands|liberty|devyani|jubilant foodworks|westlife|sapphire|restaurant brands|barbeque|speciality restaurants|page industries|raymond|kewal|go fashion|lenskart|shoppers stop|vmart|retail|fashion|lifestyle|foodworks|foods? ?works/i,
    queries: [
      '(retail OR apparel OR QSR OR restaurants OR "same-store sales" OR "festive demand" OR "wedding season" OR "consumer demand" OR GST OR "income tax") India (demand OR sales OR growth OR slowdown OR outlook)',
    ],
    rules: [
      r(/gst.{0,30}(cut|reduc|lower|slash|rationali).{0,40}(apparel|garments?|footwear|clothes|retail|restaurants?|consumer)|income tax (cut|relief).{0,25}(consum|middle class|demand|spending)|8th pay commission|festive.{0,20}(demand|sales|season).{0,20}(strong|robust|record|rise|jump|pick|surge|good)|wedding season.{0,20}(demand|sales|boost|strong)/, 'tailwind', 'demand', 'Tax relief, festive and wedding-season demand lift discretionary spending on apparel, footwear and dining.'),
      r(/(discretionary|urban|apparel|retail|consumer|qsr|restaurant|dine-?in).{0,25}(demand|spending|consumption|footfalls?|same-?store|sssg).{0,25}(weak|slow|soft|fall|decline|drop|dip|muted|subdued|sluggish|pressure|slowdown)|(slowdown|weakness|weak demand).{0,20}(retail|apparel|qsr|consumer|restaurants?)/, 'headwind', 'demand', 'Weak discretionary demand and same-store growth hit retail and restaurant earnings.'),
      r(/(same-?store|sssg|like-?for-?like).{0,25}(growth|rise|rises|jump|improv|strong|pick|recover|positive)|(retail|apparel|qsr).{0,25}(recover|rebound|revive|pick up)|(quick service|qsr).{0,25}(demand|recover)/, 'tailwind', 'demand', 'Improving same-store growth signals recovering demand and better operating leverage.'),
      r(/(cheese|chicken|palm oil|cotton|crude|packaging|commodity|raw material).{0,25}(prices?|costs?|inflation).{0,20}(rise|rises|surge|jump|spike|climb|hike|high|soar)|rent.{0,15}(rise|hike|jump)/, 'headwind', 'prices', 'Rising food, cotton or rent costs squeeze store-level margins.'),
      r(/quick commerce.{0,40}(compet|threat|disrupt|discount|price war|offline|kirana|expan)|(e-?commerce|online).{0,25}(compet|discount|price war).{0,20}(retail|apparel|supermarket)/, 'headwind', 'competition', 'Quick commerce and online competition pressure footfalls and pricing at physical retailers.'),
      r(/(store|outlet|showroom)s?.{0,25}(addition|expansion|open|opening|launch|rollout|network).{0,20}(plan|target|accelerat|aggressive|new|rapid)|plans? to open.{0,20}(stores?|outlets?)/, 'tailwind', 'orders', 'Store rollouts are the main growth lever; fast expansion supports revenue, though new-store productivity matters.'),
      r(/repo rate.{0,15}(cut|reduc|lower)|rate cut/, 'tailwind', 'rates', 'Cheaper consumer credit and lower EMIs free up discretionary spend.'),
    ],
  },
  {
    id: 'durables', label: 'Consumer durables & appliances',
    name: /voltas|blue star|havells|crompton|v-?guard|ifb|whirlpool|lg electronics|symphony|bajaj electricals|orient electric|tt?k prestige|hawkins|butterfly|dixon|amber enterprises|pg electroplast|epack|bluestar|titan|kalyan jewellers|cello|borosil/i,
    industries: ['Consumer Durables'],
    queries: [
      '("air conditioner" OR "AC sales" OR summer OR heatwave OR "copper prices" OR GST OR "appliances" OR "consumer durables") India (demand OR sales OR prices OR "GST cut" OR monsoon OR inventory)',
    ],
    rules: [
      r(/(heatwave|early summer|hot summer|scorching|temperatures?.{0,15}(soar|high|record)|summer.{0,15}(early|hot|strong)).{0,35}(ac|air.?condition|cooling|fans?|coolers?|appliance|demand|sales)|(ac|air.?condition|cooling|room air|fans?|coolers?).{0,30}(sales|demand).{0,20}(surge|jump|rise|record|strong|boom|soar)/, 'tailwind', 'weather', 'A hot summer lifts ACs, fans and coolers — the biggest seasonal earnings driver for cooling-product makers.'),
      r(/(unseasonal|heavy|early|extended) rain.{0,25}(ac|cooling|summer|appliance|demand)|(cool|mild|weak) summer.{0,25}(ac|cooling|appliance|demand)|(ac|air.?condition|cooling|fans?).{0,30}(sales|demand).{0,20}(fall|falls|fell|drop|decline|weak|slow|slump|subdued|muted)/, 'headwind', 'weather', 'A mild or rainy summer weakens sales of ACs and cooling products.'),
      r(/gst.{0,30}(cut|reduc|lower|slash|rationali).{0,40}(ac|air.?condition|tv|television|washing|refrigerator|appliance|durable)|(ac|tv|appliances?|durables?).{0,25}gst.{0,15}(cut|reduc|lower|relief)/, 'tailwind', 'policy', 'A GST cut makes appliances cheaper, lifting volumes.'),
      r(/copper.{0,25}(prices?|rates?).{0,20}(rise|rises|surge|jump|spike|climb|high|record|all-time|soar)|(aluminium|steel|plastic|polymer|panel|compressor).{0,20}(prices?|costs?).{0,15}(rise|surge|jump|spike)|(memory|dram|chip).{0,15}(prices?).{0,15}(rise|surge|jump)/, 'headwind', 'prices', 'Copper, aluminium, steel and component cost increases squeeze appliance margins until price hikes follow.'),
      r(/copper.{0,25}(prices?|rates?).{0,20}(fall|falls|fell|drop|decline|slump|slide|ease|soften)|(aluminium|steel|plastic|polymer).{0,20}(prices?|costs?).{0,15}(fall|drop|decline|ease)/, 'tailwind', 'prices', 'Cheaper copper, aluminium and plastics widen appliance margins.'),
      r(/(inventory|channel stock|dealer stock).{0,20}(high|build|pile|elevated|rise|glut|overstock)|(bee|energy rating|star rating).{0,25}(norms?|rules?|change|new|revis)/, 'mixed', 'regulatory', 'High channel inventory or new energy-rating norms can trigger discounting or a one-off pre-buy/destock cycle.'),
      ...generic(/appliance|electronics|durable|furniture/),
    ],
  },
  {
    id: 'ems', label: 'Electronics manufacturing (EMS)',
    name: /dixon|amber enterprises|kaynes|syrma|pg electroplast|epack|avalon tech|centum|sahasra|elin electronics|cyient dlm|data patterns|netweb|aequs|gng electronics|sky gold|vvdn|electronics|technolog/i,
    news: /\bems\b|electronics manufacturing|semiconductor|smartphone/i,
    queries: [
      '(electronics manufacturing OR EMS OR PLI OR ECMS OR "component manufacturing" OR iPhone OR "China plus one" OR semiconductor OR OSAT) India (approval OR scheme OR exports OR tariff OR order OR JV)',
    ],
    rules: [
      r(/(ecms|electronics component manufacturing).{0,30}(approv|scheme|guidelines|incentive|proposals?|clears?|launch|investment)|\bpli\b.{0,25}(electronics|smartphone|it hardware|component)|(semiconductor|osat|fab|display fab|chip).{0,25}(approv|clears?|incentive|plant|unit|cabinet|invest)/, 'tailwind', 'policy', 'Component and semiconductor incentives deepen India\'s electronics supply chain and support EMS growth.'),
      r(/(apple|iphone|samsung|xiaomi|foxconn|pegatron).{0,40}(india|indian).{0,30}(production|manufactur|export|shift|expand|assembl|plant)|(smartphone|electronics|mobile).{0,25}exports?.{0,20}(rise|rises|surge|jump|record|grow|high)|china plus one|china \+ ?1/, 'tailwind', 'demand', 'More phone and electronics production and exports moving to India boost EMS volumes.'),
      r(/(us|u\.s\.|trump).{0,30}(tariffs?|duty|duties|levy).{0,30}(smartphone|electronics|semiconductor|phones?|iphone)|(smartphone|electronics).{0,20}(us tariffs?)/, 'headwind', 'trade', 'US tariffs on smartphones/electronics threaten export volumes and margins.'),
      r(/(press note 3|chinese (jv|joint venture|investment|partner)).{0,40}(approv|eas|relax|clears?|nod|allow)|(approv|eas|relax|clears?|allow).{0,40}(press note 3|chinese (jv|joint venture|investment))/, 'tailwind', 'policy', 'Approvals for Chinese technology joint ventures unlock new component and product lines for EMS companies.'),
      r(/(memory|dram|nand|chip|component|semiconductor).{0,25}(prices?|costs?|shortage).{0,20}(rise|rises|surge|jump|spike|shortage|hike|climb|crunch)|(dram|memory chip).{0,15}shortage/, 'headwind', 'prices', 'Rising memory/chip prices or shortages raise input cost and risk production.'),
      ...generic(/electronics|smartphone|mobile|semiconductor/),
    ],
  },
  {
    id: 'jewellery', label: 'Jewellery & gold',
    name: /titan|kalyan jewellers|senco gold|pc jeweller|thangamayil|goldiam|sky gold|p n gadgil|bluestone|jewel|gold|diamond|vaibhav global|rajesh exports|motisons|tribhovandas/i,
    queries: [
      '("gold price" OR "gold import duty" OR jewellery OR "wedding season" OR "Akshaya Tritiya" OR hallmarking OR "lab-grown diamonds") India (demand OR duty OR prices OR sales OR regulation)',
    ],
    rules: [
      r(/(gold|bullion).{0,25}(import )?duty.{0,25}(cut|reduc|lower|slash|scrap)|(cut|reduc|lower|slash).{0,20}(gold|bullion).{0,10}(import )?duty/, 'tailwind', 'policy', 'A lower gold import duty cuts prices for buyers and squeezes the smuggling/grey market, which favours organised jewellers.'),
      r(/(gold|bullion).{0,25}(import )?duty.{0,25}(hike|rais|increase)|(hike|rais|increase).{0,20}(gold|bullion).{0,10}(import )?duty/, 'headwind', 'policy', 'A higher gold import duty raises jewellery prices and can dent demand.'),
      r(/gold.{0,25}(price|prices|rate).{0,25}(record|all-time|surge|jump|rally|soar|hit|high|rise|rises|climb|above)|gold (hits?|crosses?|touch).{0,15}(record|all-time|₹|rs|\$)/, 'mixed', 'prices', 'Record gold prices give inventory gains and better sentiment for jewellers, but can reduce buying volumes (tonnage) and push customers to lighter pieces.'),
      r(/gold.{0,25}(price|prices|rate).{0,25}(fall|falls|fell|drop|slump|plunge|tumble|crash|decline|dip|slide)/, 'mixed', 'prices', 'Falling gold prices can revive buying volumes but create inventory losses for jewellers.'),
      r(/(wedding|festive|diwali|dhanteras|akshaya tritiya|dhanteras).{0,25}(demand|sales|season|buying).{0,20}(strong|robust|record|rise|jump|pick|surge|good|boost)|jewellery.{0,20}(demand|sales).{0,20}(strong|robust|rise|jump|record|pick|surge)/, 'tailwind', 'demand', 'Wedding and festive seasons are the peak for jewellery demand.'),
      r(/(lab-?grown|lgd).{0,30}(diamond|demand|prices?|competition|threat|boom|surge)|hallmark(ing)?.{0,30}(rules?|mandatory|norms?|new|hiu)/, 'mixed', 'competition', 'Lab-grown diamonds and hallmarking rules reshape pricing, competition and compliance cost.'),
      ...generic(/jewel|gems?\b|diamond|gold/),
    ],
  },
  {
    id: 'textiles', label: 'Textiles & apparel exports',
    name: /arvind\b|gokaldas|indo count|k\.?p\.?r\.? mill|kitex|pds|page industries|raymond|trident|vardhman|welspun living|pearl global|sutlej|himatsingka|alok|garment|textile|spinning|apparel|cotton|weaving/i,
    industries: ['Textiles'],
    queries: [
      '(textile OR apparel OR garment OR cotton OR "home textiles") India exports (tariff OR duty OR orders OR prices OR "trade deal" OR Bangladesh OR FTA OR "cotton prices" OR "US tariff")',
    ],
    rules: [
      r(/(us|u\.s\.|trump|washington).{0,40}(tariffs?|duty|duties|levy).{0,40}(india|indian).{0,30}(cut|reduc|lower|slash|eas|lift|scrap|withdraw|exempt|deal|pact)|(india|indian).{0,20}(us|u\.s\.).{0,25}(trade deal|trade pact|trade agreement).{0,40}(textile|apparel|garment|tariff)|textile.{0,30}(tariff relief|duty relief|trade deal)/, 'tailwind', 'trade', 'Lower US tariffs on Indian goods restore price competitiveness against Vietnam/Bangladesh in the US — the biggest textile export market.'),
      r(/(us|u\.s\.|trump).{0,40}(tariffs?|duty|duties).{0,40}(india|indian).{0,30}(textile|apparel|garment|home textile|50%|25%)|(textile|apparel|garment|home textile).{0,30}(us tariff|tariff hike|50% tariff|tariff blow|hit by tariff)|export orders?.{0,25}(cancel|halt|hit|loss|shift)/, 'headwind', 'trade', 'Steep US tariffs on Indian textiles and apparel cut orders and force price concessions.'),
      r(/(india).{0,20}(uk|eu|european union|efta|oman|australia|new zealand).{0,25}(fta|free trade|trade (deal|pact|agreement)).{0,40}(textile|apparel|garment|duty)|(textile|apparel|garment).{0,30}(fta|free trade).{0,20}(uk|eu|oman|australia)|zero duty.{0,25}(textile|apparel|garment)/, 'tailwind', 'trade', 'Duty-free access to the UK/EU/other markets under FTAs widens the addressable export market.'),
      r(/cotton.{0,25}(prices?|rates?).{0,25}(fall|falls|fell|drop|slump|decline|ease|soften|low)|cotton.{0,20}(import )?duty.{0,20}(waive|remov|scrap|cut|exempt|reduc)/, 'tailwind', 'prices', 'Cheaper cotton (or removal of the import duty) cuts the main raw-material cost.'),
      r(/cotton.{0,25}(prices?|rates?).{0,25}(rise|rises|surge|jump|spike|climb|high|hike|soar)|(cotton|yarn).{0,25}(shortage|crop (loss|damage))/, 'headwind', 'prices', 'Costlier cotton raises raw-material cost and squeezes margins if it cannot be passed on.'),
      r(/bangladesh.{0,40}(unrest|crisis|turmoil|strike|shutdown|tension|orders?.{0,20}(shift|move|switch)|political).{0,30}|orders?.{0,25}(shift|move|switch|divert).{0,25}(from bangladesh|to india)|china plus one.{0,25}(apparel|textile|garment)/, 'tailwind', 'demand', 'Disruption in Bangladesh or supply-chain diversification from China shifts buyer orders toward Indian manufacturers.'),
      ...generic(/textile|apparel|garment|cotton|home furnishing/),
    ],
  },
  // ---------------------------------------------------------------- services
  {
    id: 'travel', label: 'Airlines, airports, hotels & travel',
    name: /interglobe|indigo|spicejet|gmr airports|hotel|lemon tree|chalet|\beih\b|leela|samhi|indian hotels|itc hotels|thomas cook|\btbo\b|le travenues|ixigo|irctc|yatra|easy ?trip|travel|airport|aviation|airlines|resorts?|palaces/i,
    queries: [
      '(aviation OR airlines OR "air traffic" OR "passenger traffic" OR "ATF prices" OR "jet fuel" OR hotels OR occupancy OR "foreign tourist arrivals" OR DGCA OR airspace) India (demand OR fuel OR traffic OR rates OR disruption OR policy)',
    ],
    rules: [
      r(/(atf|jet fuel|aviation turbine fuel).{0,25}(prices?).{0,20}(cut|reduc|lower|slash|fall|falls|fell|drop|decline|ease)|(crude|oil).{0,15}(fall|drop|slump|plunge).{0,25}(airlines?|aviation)/, 'tailwind', 'prices', 'Fuel is the largest airline cost; cheaper ATF lifts margins directly.'),
      r(/(atf|jet fuel|aviation turbine fuel).{0,25}(prices?).{0,20}(hike|rais|increase|rise|rises|surge|jump|spike|high)|(crude|oil).{0,15}(surge|spike|jump|rally|soar).{0,25}(airlines?|aviation)/, 'headwind', 'prices', 'Costlier ATF squeezes airline margins because fuel is the largest cost item.'),
      r(/(passenger|air|domestic|airport|flyers|traffic).{0,25}(traffic|passengers?|footfalls?|numbers?).{0,25}(record|rise|rises|jump|surge|high|grow|growth|strong|all-time)|record.{0,15}(air|passenger|flyers)|(foreign )?tourist arrivals.{0,20}(rise|jump|surge|record|high|grow)/, 'tailwind', 'demand', 'Rising passenger traffic and tourist arrivals lift load factors, airport throughput and room demand.'),
      r(/(flights?|airlines?|airport).{0,30}(cancel|grounded|groundings?|disrupt|chaos|delays?|crisis|suspend)|dgca.{0,25}(penalt|fine|action|probe|crackdown|ban|audit|show.?cause)|(engine|pratt|cfm|p&w).{0,30}(issue|groundings?|shortage|problem|recall|inspection)|airspace.{0,25}(clos|restrict|ban|shut)|(pakistan|russian|iran).{0,15}airspace/, 'headwind', 'execution', 'Groundings, regulatory action or closed airspace raise cost and hit capacity and reliability.'),
      r(/(hotel|hospitality).{0,30}(occupancy|arr|revpar|demand|rates?|tariffs?).{0,25}(rise|rises|jump|surge|record|strong|high|grow|improv|boost|firm)|wedding season.{0,20}(hotel|hospitality)|(mice|corporate|conference).{0,15}(demand|travel).{0,15}(rise|strong|pick)/, 'tailwind', 'demand', 'Higher occupancy and average room rates drive hotel earnings at high operating leverage.'),
      r(/(hotel|hospitality).{0,30}(supply|new rooms?|inventory).{0,20}(glut|surge|jump|rise|increase|oversupply)|(hotel).{0,25}(occupancy|arr|demand).{0,20}(weak|slow|fall|falls|decline|drop|soft)/, 'headwind', 'demand', 'Weak hotel demand or a supply glut caps occupancy and room rates.'),
      r(/(visa|e-?visa).{0,25}(eas|relax|free|waive|expand|launch|simplif)|(uk|us|india).{0,15}(visa).{0,15}(eas|relax|waive)/, 'tailwind', 'policy', 'Easier visas support inbound and outbound travel volumes.'),
      ...generic(/tourism|travel|visa|hotel|aviation/),
    ],
  },
  {
    id: 'logistics', label: 'Ports, logistics & shipping',
    name: /adani ports|jsw infrastructure|gujarat pipavav|container corporation|\bconcor\b|delhivery|tvs supply|blackbuck|shadowfax|great eastern|shipping corp|shreeji|knowledge marine|allcargo|vrl logistics|mahindra logistics|transport corp|gateway distriparks|redington|snowman|aegis|logistics|shipping|\bports?\b|freight|cargo|container/i,
    queries: [
      '(freight rates OR "Red Sea" OR "container rates" OR "port volumes" OR "cargo volumes" OR "tanker rates" OR "dry bulk" OR "dedicated freight corridor" OR "e-commerce logistics") India (ports OR shipping OR logistics OR rates OR volumes OR disruption OR policy)',
    ],
    rules: [
      r(/(freight|charter|tanker|container|dry ?bulk|vlcc|bdi|baltic).{0,25}(rates?|index).{0,25}(rise|rises|surge|jump|spike|climb|high|soar|record|firm)|red sea.{0,30}(attack|disrupt|divert|crisis|reroute|avoid)|(suez|red sea).{0,20}(diver|avoid|disrupt)/, 'mixed', 'prices', 'Higher freight and charter rates lift shipowners\' earnings but raise costs for exporters and container/logistics operators; the direction depends on whether the company owns ships or moves cargo.'),
      r(/(freight|charter|tanker|container|dry ?bulk|vlcc|bdi|baltic).{0,25}(rates?|index).{0,25}(fall|falls|fell|drop|slump|plunge|decline|slide|soften|weak|low|tumble)|(overcapacity|oversupply).{0,20}(shipping|vessels?|containers?)/, 'mixed', 'prices', 'Falling freight rates hit shipowners\' earnings but lower costs for exporters and logistics users.'),
      r(/(port|cargo|container|throughput|volumes?).{0,25}(volumes?|traffic|throughput|handling|cargo).{0,25}(rise|rises|jump|record|surge|grow|growth|strong|high|up|all-time)|(record|highest).{0,15}(cargo|container|port) (volumes?|handling)|(eximp|exim) (volumes?|trade).{0,15}(rise|jump|record)/, 'tailwind', 'demand', 'Rising cargo volumes raise throughput at ports, rail terminals and logistics providers.'),
      r(/(port|cargo|container|exports?|trade).{0,25}(volumes?|traffic|throughput|handling|demand).{0,25}(fall|falls|fell|drop|decline|slump|slow|weak|dip|decline)|(us|trump).{0,25}tariffs?.{0,25}(ports?|cargo|shipping|exports?|container)/, 'headwind', 'demand', 'Falling cargo volumes or tariff-hit trade lower throughput.'),
      r(/(diesel|fuel|bunker).{0,25}(prices?).{0,20}(rise|rises|surge|jump|spike|hike|climb|high)|(e-?way bill|gst).{0,25}(change|hike|rule|new)|toll.{0,20}(hike|rais|increase)/, 'headwind', 'prices', 'Fuel, tolls and compliance costs squeeze logistics margins.'),
      r(/(dedicated freight corridor|dfc|gati shakti|national logistics policy|sagarmala|maritime).{0,40}(launch|open|commission|approve|expand|boost|new|push|investment|plan)|(freight|rail).{0,25}(corridor|terminal).{0,25}(approve|launch|commission|open)/, 'tailwind', 'policy', 'Logistics infrastructure push (DFC, ports, terminals) improves cost and reach for the sector.'),
      r(/(e-?commerce|online shopping|festive|quick commerce).{0,30}(shipments?|volumes?|orders?|parcels?).{0,20}(rise|rises|jump|surge|record|grow|strong|high|boom)|(delhivery|blackbuck|express logistics).{0,30}(record|volume|growth|surge)/, 'tailwind', 'demand', 'More e-commerce parcels and truck-tech volumes lift revenue for express logistics and freight platforms.'),
      ...generic(/shipping|freight|cargo|\bports?\b|export/),
    ],
  },
  {
    id: 'internet', label: 'Internet platforms & payments',
    name: /eternal|swiggy|info edge|meesho|nykaa|fsn e-?commerce|lenskart|urban company|pb fintech|policybazaar|one 97|paytm|pine labs|justdial|indiamart|cartrade|zomato|naukri|brainbees|firstcry|physicswallah|groww|billionbrains|affle|nazara|zaggle|onemi|rategain|easy ?trip|ixigo|le travenues|mobikwik|delhivery|yatra|lenskart/i,
    queries: [
      '("quick commerce" OR "food delivery" OR e-commerce OR "gig workers" OR "social security code" OR UPI OR "digital payments" OR fintech OR "online gaming") India (regulation OR competition OR losses OR growth OR profit OR "MDR" OR FDI OR ban)',
    ],
    rules: [
      r(/(gig|platform) workers?.{0,40}(social security|code|law|bill|rules?|benefits?|minimum wage|insurance|cess|contribution|regulat)|social security code.{0,30}(gig|platform)|(aggregator|platform).{0,20}(contribution|levy|cess).{0,15}(gig|worker|revenue)/, 'headwind', 'regulatory', 'Gig-worker social-security or wage rules raise delivery cost per order for platforms.'),
      r(/quick commerce.{0,40}(price war|discount|cash burn|losses?|compet|crowd|margin|saturat|fdi|inventory.?led)|(blinkit|zepto|instamart|bigbasket|flipkart minutes|amazon now).{0,40}(expand|compet|discount|price war|launch|raise|funding|burn)/, 'headwind', 'competition', 'Heavy competition and discounting in quick commerce raise cash burn and delay profitability.'),
      r(/(festive|diwali|big billion|great indian).{0,30}(sales|gmv|orders?|demand).{0,25}(record|rise|surge|jump|strong|high|boom)|(gmv|orders?|transacting users?|order volume).{0,25}(record|rise|surge|jump|strong|high|grow|growth)|(profit(able|ability)?|positive ebitda|adjusted ebitda).{0,25}(turn|first|achiev|reach|swing|improv|positive)/, 'tailwind', 'demand', 'Rising order volumes and a path to profitability are the main re-rating drivers for consumer-internet platforms.'),
      r(/(upi).{0,35}(mdr|charges?|fee|fees|merchant discount|cap|limit|market share cap).{0,25}(impos|levy|introduc|plan|consider|hike|cap|allow|waive)|upi.{0,30}(subsid|incentive).{0,20}(cut|reduc|end|withdraw|extend)/, 'mixed', 'regulatory', 'UPI fee/subsidy/market-cap rules decide whether payment companies can monetise volumes; the direction depends on the rule.'),
      r(/(online|real money).{0,20}gaming.{0,40}(ban|bill|law|curb|restrict|prohibit|tax|gst|regulat)|gaming bill|promotion and regulation of online gaming/, 'headwind', 'regulatory', 'Online-gaming bans or steep taxes shrink the real-money gaming market and the ad spend linked to it.'),
      r(/(ecommerce|e-?commerce|marketplace).{0,40}(fdi|rules?|regulation|policy|crackdown|ban|probe|cci|investigation|antitrust)|(cci|competition commission).{0,25}(probe|investigat|order|penalt|fine).{0,25}(amazon|flipkart|swiggy|zomato|eternal|platform|quick)/, 'headwind', 'regulatory', 'Regulatory probes or stricter e-commerce rules can constrain discounting, commissions or business models.'),
      r(/(digital|online).{0,20}(ad|advertising).{0,20}(spend|revenue).{0,15}(rise|jump|surge|strong|grow|growth|record)|(job|hiring|recruitment).{0,25}(rebound|pick|revive|rise|strong|surge)/, 'tailwind', 'demand', 'Stronger ad spending and hiring lift revenue for classifieds and ad-tech platforms.'),
    ],
  },
  {
    id: 'realty', label: 'Real estate',
    name: /realty|estate|properties|developers|\bdlf\b|godrej properties|lodha|oberoi|phoenix mills|prestige|brigade|sobha|puravankara|sunteck|signatureglobal|anant raj|tarc|embassy|bagmane|brookfield india|mindspace|nexus|reit|housing|homes|land/i,
    industries: ['Realty'],
    queries: [
      '("housing sales" OR "real estate" OR "home loan" OR "launches" OR RERA OR "stamp duty" OR "cement prices" OR "office leasing" OR REIT) India (demand OR prices OR policy OR "rate cut" OR inventory OR sales OR slowdown)',
    ],
    rules: [
      r(/(repo rate|policy rate|home loan rates?|interest rates?).{0,20}(cut|reduc|lower|slash|cheaper|ease)|rate cut|home loans?.{0,25}(cheaper|rate cut|lower rates?|emi.{0,10}(fall|lower|cut))/, 'tailwind', 'rates', 'Lower home-loan rates cut EMIs and lift housing affordability and sales.'),
      r(/housing sales?.{0,30}(fall|falls|fell|drop|decline|slump|weak|slow|dip|down|plunge|muted)|unsold (inventory|stock|homes?).{0,20}(rise|rises|jump|surge|high|build|pile|increase|climb)|launches?.{0,20}(fall|drop|decline|slump|weak|dip)|(home|housing|property) (sales|demand).{0,20}(slows?|weakens?|cools?)/, 'headwind', 'demand', 'Falling sales and rising unsold inventory slow launches and cash flows for developers.'),
      r(/(housing|home|residential|property) (sales|bookings?|demand|pre-?sales?).{0,30}(record|rise|rises|jump|surge|strong|high|grow|growth|boom|best|double)|(pre-?sales?|bookings?).{0,20}(record|rise|jump|surge|strong|high|grow)|record (sales|launches|pre-?sales)/, 'tailwind', 'demand', 'Strong housing sales and pre-sales drive developers\' cash flows and the launch pipeline.'),
      r(/(stamp duty|registration).{0,25}(cut|reduc|lower|waive|slash|relief|exempt)|(rera|real estate).{0,20}(reform|relief|incentive|boost|push)|(affordable housing).{0,20}(scheme|push|boost|incentive|tax|relief)/, 'tailwind', 'policy', 'Tax or stamp-duty relief and supportive housing policy lift demand.'),
      r(/(steel|cement|construction|input|land|labour).{0,25}(cost|costs|prices?).{0,20}(rise|rises|surge|jump|spike|hike|climb|inflation|high)|(stamp duty|registration).{0,20}(hike|rais|increase)/, 'headwind', 'prices', 'Rising construction input costs or tax hikes squeeze developer margins and affordability.'),
      r(/(office|commercial|gcc|global capability).{0,30}(leasing|absorption|demand|space).{0,25}(record|rise|rises|jump|surge|strong|high|grow|boom|best)|gcc.{0,25}(leas|office|expan)|(reits?).{0,25}(distribution|occupancy|leasing).{0,20}(rise|strong|high|record|grow)/, 'tailwind', 'demand', 'Strong office leasing (GCCs, IT, BFSI) lifts rentals and REIT distributions.'),
      r(/(luxury|premium|high-?end).{0,25}(housing|homes?|segment|sales|demand).{0,20}(surge|boom|jump|rise|strong|record|grow|robust)|(ultra-?luxury|luxury homes?).{0,20}(sales|demand).{0,15}(rise|jump|record|surge)/, 'tailwind', 'demand', 'Luxury and premium housing demand is the fastest-growing, highest-margin slice for listed developers.'),
    ],
  },
  {
    id: 'telecom', label: 'Telecom & telecom equipment',
    name: /bharti airtel|bharti hexacom|vodafone idea|indus towers|tata communications|tata teleservices|\bhfcl\b|\biti\b|railtel|route mobile|sterlite tech|tejas networks|optiemus|hfcl|telecom|communications|networks/i,
    industries: ['Telecommunication'],
    queries: [
      '(telecom tariff OR ARPU OR spectrum OR AGR OR Jio OR Airtel OR "Vodafone Idea" OR 5G OR "optical fibre" OR BharatNet OR satcom OR Starlink) India (hike OR relief OR auction OR order OR duty OR competition)',
    ],
    rules: [
      r(/(hikes?|rais\w*|increas\w*|costlier|higher|jump|rise)\b.{0,35}(tariffs?|plans?|recharges?|mobile bills?|data (rates|prices))|(tariffs?|recharges?|mobile bills?|plans?).{0,35}(hike|rais\w*|increas\w*|costlier|jump|rise)|arpu.{0,25}(rise|rises|jump|improv|grow|growth|record|increase)/, 'tailwind', 'prices', 'Tariff hikes (or credible expectations of them) and rising ARPU flow straight to telecom revenue and margins.'),
      r(/agr.{0,30}(relief|waive|waiver|reduc|moratorium|freeze|rework|restructur|supreme court|interest|penalt)|(relief|waiver|moratorium).{0,20}agr|government stake.{0,30}(vodafone|vi\b)|(spectrum|dues).{0,25}(conversion|equity|relief|waive)/, 'tailwind', 'policy', 'AGR/spectrum-dues relief eases the balance-sheet burden, especially for Vodafone Idea.'),
      r(/spectrum.{0,30}(auction|price|pricing|reserve|allocation|cost|satcom|admin)|satcom.{0,40}(spectrum|allocation|licen[cs]e|starlink|launch|admin)|starlink.{0,30}(india|launch|licen[cs]e|approv|price|service)/, 'mixed', 'regulatory', 'Spectrum pricing and satcom competition change costs and market structure; read whether costs rise or competition intensifies.'),
      r(/(telecom|mobile).{0,20}(subscribers?|customers?).{0,25}(add|adds|gain|loss|lose|decline|churn|exit|fall)|(airtel|jio|vi\b|vodafone idea).{0,25}(add|gain|lose|loss).{0,15}(subscribers?|users?|customers?)/, 'mixed', 'demand', 'Subscriber gains and losses shift market share among the three private operators.'),
      r(/bharatnet.{0,30}(order|tender|award|contract|phase|expan|bid|rollout)|optical fibre.{0,30}(anti-?dumping|duty|demand|prices?|order|rise|surge)|(5g).{0,20}(rollout|order|tender|capex|equipment).{0,15}(rise|jump|surge|strong|new|big)/, 'tailwind', 'orders', 'BharatNet, 5G-rollout and fibre-duty decisions feed orders for network equipment and fibre manufacturers.'),
      r(/(capex|investment).{0,25}(cut|slash|defer|slow|lower)|(telecom|telco).{0,15}(capex|spending).{0,15}(cut|slow|lower|fall|decline)|(equipment|vendor).{0,20}(orders?|demand).{0,15}(slow|fall|drop|weak)/, 'headwind', 'orders', 'Lower telecom capex reduces equipment and tower-sharing demand.'),
    ],
  },
  {
    id: 'media', label: 'Media & entertainment',
    name: /pvr|inox leisure|sun tv|zee entertainment|network18|saregama|tips music|nazara|prime focus|dish tv|tv today|jagran|hindustan media|d\.?b\.? corp|media|entertainment|publication|music|cinema/i,
    industries: ['Media Entertainment & Publication'],
    queries: [
      '(box office OR OTT OR IPL OR "advertising revenue" OR "ad spends" OR TRAI OR "music streaming" OR "online gaming" OR cinema OR "film releases") India (record OR collections OR growth OR slowdown OR regulation OR ban OR deal)',
    ],
    rules: [
      r(/box office.{0,30}(record|blockbuster|surge|jump|strong|high|best|boom|crore|bumper)|(film|movie|release).{0,25}(collections?|opening).{0,20}(record|strong|blockbuster|crore|bumper)|(footfalls?|admissions?).{0,20}(rise|jump|record|surge|strong)/, 'tailwind', 'demand', 'A strong box-office slate lifts footfalls and food-and-beverage income for multiplexes.'),
      r(/box office.{0,30}(slump|weak|dull|poor|fall|falls|fell|drop|decline|disappoint|flop|lacklustre|drought)|(films?|movies?).{0,20}(flop|disappoint)|(footfalls?|admissions?).{0,20}(fall|drop|decline|dip|weak|slump)/, 'headwind', 'demand', 'A weak release slate and falling footfalls hit multiplex earnings.'),
      r(/(advertising|ad|adex).{0,25}(revenue|spends?|spending|growth).{0,25}(rise|rises|jump|surge|strong|record|high|grow|growth|rebound|recover|boost)|(ipl|cricket|world cup|election|festive).{0,25}(ad|advertising|adex|media).{0,20}(boost|surge|jump|rise|demand)/, 'tailwind', 'demand', 'Big sporting/festive events and a rebound in ad spending lift broadcaster and publisher revenue.'),
      r(/(advertising|ad|adex).{0,25}(revenue|spends?|spending|growth).{0,25}(fall|falls|fell|drop|decline|slump|weak|slow|dip|muted|subdued|pressure)|ad (slowdown|weakness)/, 'headwind', 'demand', 'Weak advertising spending hits broadcaster and publisher revenue.'),
      r(/(online|real money).{0,20}gaming.{0,40}(ban|bill|law|curb|restrict|prohibit|tax|gst|regulat)|gaming bill|promotion and regulation of online gaming|(trai|government).{0,25}(ott|streaming|broadcast).{0,20}(regulat|rules?|curb|bill|censor)/, 'headwind', 'regulatory', 'Gaming bans, broadcast/OTT rules or heavier taxes can shrink the addressable market or raise compliance cost.'),
      r(/(music|audio).{0,20}(streaming|licens\w+|rights?).{0,30}(deal|rate|hike|rise|growth|boom|record|subscribers?)|(ott|streaming).{0,25}(rights?|deal|licen[cs]\w+).{0,15}(sign|win|acquire|buy|sell)/, 'tailwind', 'demand', 'Licensing and streaming growth drives recurring revenue for content owners.'),
    ],
  },
  {
    id: 'water', label: 'Water, environment & utilities',
    name: /va tech wabag|ion exchange|enviro infra|refex|vishnu|pennar|eldeco|thermax|kirloskar brothers|\bksb\b|water|environment|waste|recycl|sewage/i,
    industries: ['Utilities'],
    queries: [
      '("Jal Jeevan Mission" OR "water treatment" OR desalination OR sewage OR "Namami Gange" OR AMRUT OR "waste to energy" OR "ash utili") India (order OR tender OR allocation OR payment OR extension OR budget OR funding)',
    ],
    rules: [
      r(/jal jeevan mission.{0,40}(extend|extension|allocation|outlay|fund|boost|approve|increase|2028|2030)|(namami gange|amrut|swachh bharat).{0,30}(allocation|fund|phase|extend|approve|tender|boost)|(budget|allocation).{0,30}(water|sanitation|sewage|jal)/, 'tailwind', 'policy', 'Extended or better-funded water missions widen the tender pipeline for water and wastewater EPC companies.'),
      r(/(payment|dues|funds?).{0,25}(delay|pending|stuck|stall|unpaid|halt|crunch)|jal jeevan.{0,30}(delay|halt|stall|funds? (crunch|shortfall)|pending bills?)/, 'headwind', 'credit', 'Delayed state/central payments and funding gaps stretch receivables and slow execution.'),
      r(/(desalination|water treatment|sewage|wastewater|stp|etp|water supply|waste.?to.?energy).{0,30}(order|tender|award|contract|bag|win|secur|bid|lowest bidder|project)/, 'tailwind', 'orders', 'New water and waste-treatment awards add to the order book.'),
    ],
  },
];

// macro drivers used when no business theme is recognised at all (industry only)
const MACRO = {
  id: 'macro', label: 'Broad economy',
  queries: ['India economy (RBI OR GST OR "Union Budget" OR tariffs OR inflation OR GDP OR "rate cut" OR crude OR rupee) outlook'],
  rules: [
    r(/(rbi|repo rate|policy rate).{0,20}(cut|reduc|lower)|rate cut/, 'tailwind', 'rates', 'Lower interest rates reduce borrowing cost and support demand for rate-sensitive businesses.'),
    r(/(rbi|repo rate|policy rate).{0,20}(hike|rais|increase)|rate hike/, 'headwind', 'rates', 'Higher interest rates raise borrowing cost and weigh on rate-sensitive businesses.'),
    r(/gst.{0,25}(cut|reduc|lower|rationali|relief)/, 'tailwind', 'policy', 'GST relief lowers prices and supports consumption.'),
    r(/(us|u\.s\.|trump).{0,30}(tariffs?|duty|duties).{0,30}(india|indian)/, 'headwind', 'trade', 'US tariffs on Indian goods hurt exporters.'),
    r(/(crude|brent|oil).{0,25}(surge|spike|jump|rally|soar|rise|rises|climb|high)/, 'headwind', 'prices', 'Costlier crude raises fuel and input costs across the economy.'),
    r(/(crude|brent|oil).{0,25}(fall|falls|fell|drop|slump|plunge|tumble|slide|decline|ease)/, 'tailwind', 'prices', 'Cheaper crude lowers fuel and input costs and helps inflation.'),
    r(/gdp.{0,20}(grow|growth|expan|beat|strong|rise|jump)|(pmi|iip).{0,25}(expan|rise|strong|jump|high)/, 'tailwind', 'demand', 'Strong growth data points to healthy demand.'),
    r(/gdp.{0,20}(slow|slows|weak|miss|fall|contract|decline)|(pmi|iip).{0,25}(contract|weak|fall|dip|slow)/, 'headwind', 'demand', 'Weak growth data points to softer demand.'),
    r(/rupee.{0,25}(record low|all-time low|weak|falls|fell|slide|slump)/, 'mixed', 'currency', 'A weak rupee helps exporters but raises costs for importers and those with dollar debt.'),
  ],
};

// NSE industry -> fallback themes (weak evidence; the UI says "industry default")
const INDUSTRY_DEFAULT = {
  'Capital Goods': ['capgoods'], 'Financial Services': ['nbfc'], 'Healthcare': ['pharma'], 'Automobile and Auto Components': ['autos'],
  'Chemicals': ['chemicals'], 'Fast Moving Consumer Goods': ['fmcg'], 'Consumer Services': ['retail'], 'Information Technology': ['itservices'],
  'Consumer Durables': ['durables'], 'Metals & Mining': ['steel'], 'Services': ['logistics'], 'Construction': ['infra'], 'Power': ['power'],
  'Realty': ['realty'], 'Oil Gas & Consumable Fuels': ['omc'], 'Construction Materials': ['cement'], 'Textiles': ['textiles'],
  'Telecommunication': ['telecom'], 'Media Entertainment & Publication': ['media'], 'Utilities': ['water'],
};

// Symbol-level overrides where the name alone does not say what the business is
const SYM_THEMES = {
  RELIANCE: ['omc', 'telecom', 'retail'], ADANIENT: ['nonferrous', 'infra'], ITC: ['fmcg'], GRASIM: ['cement', 'paints'],
  HAL: ['defence'], BEL: ['defence'], BDL: ['defence'], MAZDOCK: ['defence'], GRSE: ['defence'], COCHINSHIP: ['defence'], DATAPATTNS: ['defence'],
  SOLARINDS: ['defence', 'chemicals'], BEML: ['defence', 'railways'], MIDHANI: ['defence'], PARAS: ['defence'], ASTRAMICRO: ['defence'],
  ZENTEC: ['defence'], APOLLO: ['defence', 'ems'], AZAD: ['defence'], MTARTECH: ['defence'], UNIMECH: ['defence'], AEQUS: ['defence', 'ems'],
  RVNL: ['railways'], IRCON: ['railways'], RITES: ['railways'], TITAGARH: ['railways'], JWL: ['railways'], TEXRAIL: ['railways'], IRCTC: ['travel', 'railways'],
  RAILTEL: ['telecom', 'railways'], HBLENGINE: ['railways', 'powerequip', 'defence'],
  WAAREEENER: ['solar'], WAAREERTL: ['solar'], PREMIERENE: ['solar'], SUZLON: ['solar'], INOXWIND: ['solar'], VIKRAMSOLAR: ['solar'],
  ACMESOLAR: ['power'], ADANIGREEN: ['power'], NTPCGREEN: ['power'], KPIGREEN: ['power'], NHPC: ['power'], SJVN: ['power'],
  BHEL: ['powerequip', 'capgoods'], SIEMENS: ['powerequip', 'capgoods'], ABB: ['powerequip', 'capgoods'], CGPOWER: ['powerequip'],
  POLYCAB: ['powerequip'], KEI: ['powerequip'], HAVELLS: ['durables', 'powerequip'], APARINDS: ['powerequip'], HITACHIENERG: ['powerequip'],
  TATAMOTORS: ['autos'], TMPV: ['autos', 'ev'], TMCV: ['autos'], OLAELEC: ['ev', 'autos'], ATHERENERG: ['ev', 'autos'], EXIDEIND: ['ev', 'autos'], ARE_M: ['ev'], AMARAJABAT: ['ev', 'autos'],
  BAJAJFINSV: ['nbfc', 'insurance'], BAJFINANCE: ['nbfc'], JIOFIN: ['nbfc'], LICHSGFIN: ['nbfc'], LICI: ['insurance'], GICRE: ['insurance'], NIACL: ['insurance'],
  BSE: ['capmarkets'], MCX: ['capmarkets'], CDSL: ['capmarkets'], CAMS: ['capmarkets'], IEX: ['capmarkets', 'power'], CRISIL: ['capmarkets'],
  PAYTM: ['internet'], POLICYBZR: ['internet', 'insurance'], PBFINTECH: ['internet', 'insurance'], ETERNAL: ['internet'], SWIGGY: ['internet'], NAUKRI: ['internet'],
  DIXON: ['ems', 'durables'], KAYNES: ['ems', 'defence'], SYRMA: ['ems'], AMBER: ['ems', 'durables'], PGEL: ['ems', 'durables'],
  TITAN: ['jewellery', 'retail'], KALYANKJIL: ['jewellery'], SENCO: ['jewellery'], PCJEWELLER: ['jewellery'],
  ASIANPAINT: ['paints'], BERGEPAINT: ['paints'], KANSAINER: ['paints'], PIDILITIND: ['paints', 'chemicals'], ASTRAL: ['paints'],
  BALRAMCHIN: ['sugar'], RENUKA: ['sugar'], EIDPARRY: ['sugar', 'agri'], PRAJIND: ['sugar'], TRIVENI: ['sugar', 'capgoods'], KRBL: ['ricefood'], LTFOODS: ['ricefood'], AWL: ['ricefood'], PATANJALI: ['ricefood', 'fmcg'],
  UNITDSPR: ['alcobev'], UNITEDBREW: ['alcobev'], RADICO: ['alcobev'], TI: ['alcobev'],
  GAIL: ['gasutil'], PETRONET: ['gasutil'], IGL: ['gasutil'], MGL: ['gasutil'], ATGL: ['gasutil'], GUJGASLTD: ['gasutil'],
  ONGC: ['upstream'], OIL: ['upstream'], COALINDIA: ['upstream'], BPCL: ['omc'], HINDPETRO: ['omc'], IOC: ['omc'], MRPL: ['omc'], CHENNPETRO: ['omc'],
  TATASTEEL: ['steel'], JSWSTEEL: ['steel'], SAIL: ['steel'], JINDALSTEL: ['steel'], NMDC: ['steel'], JSL: ['steel'],
  HINDALCO: ['nonferrous'], NATIONALUM: ['nonferrous'], VEDL: ['nonferrous'], HINDCOPPER: ['nonferrous'], HINDZINC: ['nonferrous'],
  ADANIPORTS: ['logistics'], INDIGO: ['travel'], GMRAIRPORT: ['travel'], DELHIVERY: ['logistics'], CONCOR: ['logistics'],
  LT: ['infra', 'capgoods', 'defence'], INDHOTEL: ['travel'], NTPC: ['power'], POWERGRID: ['power', 'powerequip'], TATAPOWER: ['power'],
  BHARTIARTL: ['telecom'], IDEA: ['telecom'], INDUSTOWER: ['telecom'], HFCL: ['telecom'], TEJASNET: ['telecom'], STLTECH: ['telecom'],
  DMART: ['retail', 'fmcg'], TRENT: ['retail'], NYKAA: ['internet', 'retail'],
};

module.exports = { THEMES, MACRO, KINDS, INDUSTRY_DEFAULT, SYM_THEMES };

#!/usr/bin/env python3
"""Generate Kaldreth campaign maps 02-28 (map 01 is JJ's exact Hive Ward and is never touched).

Every generated map gets a distinct wall layout, a distinct biome palette, journal-based
story text, enemies with journal names, and (maps 3+) an in-map tavern/camp door.
Placement is collision-checked and reachability-checked with the same rules as ward.js blocked().
Run from the repo root:  python3 scripts/generate_levels.py
"""
import json, math, os, random
from collections import deque

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "assets", "levels")
W, H = 1536, 1024
B = [96, 128, 1440, 896]

# ---------------------------------------------------------------- layouts
def rooms_v(xs, gaps):
    """Vertical room dividers at x positions, each with door gaps [(y1,y2),...]."""
    walls = []
    for x, gs in zip(xs, gaps):
        y = B[1]
        for (g1, g2) in sorted(gs):
            if g1 > y: walls.append([x, y, x + 34, g1])
            y = g2
        if y < B[3]: walls.append([x, y, x + 34, B[3]])
    return walls

def rooms_h(ys, gaps, x1=B[0], x2=B[2]):
    walls = []
    for y, gs in zip(ys, gaps):
        x = x1
        for (g1, g2) in sorted(gs):
            if g1 > x: walls.append([x1 if x == x1 else x, y, g1, y + 32]) if False else walls.append([x, y, g1, y + 32])
            x = g2
        if x < x2: walls.append([x, y, x2, y + 32])
    return walls

LAYOUTS = {
 "alley": lambda: [[330, 128, 470, 330], [330, 560, 470, 896], [640, 128, 760, 250], [640, 430, 760, 640],
                   [640, 790, 760, 896], [960, 330, 1100, 520], [960, 660, 1100, 896], [1180, 128, 1320, 250]],
 "market": lambda: [[300, 250, 520, 330], [300, 640, 520, 720], [700, 250, 860, 330], [700, 640, 860, 720],
                    [1010, 250, 1230, 330], [1010, 640, 1230, 720], [560, 450, 640, 580], [900, 450, 980, 580]],
 "conduits": lambda: rooms_v([420, 800, 1140], [[(560, 700)], [(200, 330), (700, 820)], [(380, 520)]]) +
                     [[560, 380, 800, 414], [960, 600, 1140, 634]],
 "vaults": lambda: rooms_v([480, 1000], [[(430, 590)], [(180, 300), (720, 840)]]) +
                   rooms_h([500], [[(180, 320), (640, 800), (1120, 1300)]]),
 "archway": lambda: [[620, 128, 660, 330], [620, 690, 660, 896], [880, 128, 920, 330], [880, 690, 920, 896],
                     [300, 400, 460, 620], [1080, 400, 1240, 620]],
 "receiving": lambda: rooms_h([470], [[(200, 330), (1180, 1320)]]) +
                      [[300, 250, 520, 290], [700, 250, 900, 290], [1060, 250, 1260, 290],
                       [300, 720, 520, 760], [700, 720, 900, 760], [1060, 720, 1260, 760]],
 "furnace": lambda: [[560, 330, 980, 370], [560, 650, 980, 690], [520, 330, 560, 690], [980, 330, 1020, 470],
                     [980, 560, 1020, 690], [200, 300, 360, 340], [1180, 680, 1360, 720]],
 "trail": lambda: [[260, 300, 520, 420], [640, 560, 900, 700], [1020, 260, 1300, 380], [1040, 640, 1120, 820],
                   [300, 640, 420, 800]],
 "warehouse": lambda: [[420, 128, 454, 420], [420, 600, 454, 896], [1080, 128, 1114, 420], [1080, 600, 1114, 896],
                       [620, 330, 900, 364], [620, 660, 900, 694], [560, 470, 600, 560], [930, 470, 970, 560]],
 "civic": lambda: rooms_v([520, 1010], [[(180, 320), (680, 830)], [(300, 450)]]) +
                  [[640, 300, 900, 340], [640, 690, 900, 730]],
 "sewer": lambda: [[300, 128, 340, 420], [300, 600, 340, 896], [600, 300, 640, 760], [900, 128, 940, 440],
                   [900, 620, 940, 896], [1180, 300, 1220, 740]],
 "sunken": lambda: [[240, 360, 560, 400], [560, 240, 600, 400], [860, 620, 1240, 660], [860, 620, 900, 860],
                    [300, 700, 520, 740], [1060, 220, 1100, 440], [700, 440, 760, 560]],
 "granny": lambda: [[380, 300, 560, 480], [980, 300, 1160, 480], [380, 560, 560, 740], [980, 560, 1160, 740],
                    [700, 420, 840, 610]],
 "outpost": lambda: rooms_h([360, 660], [[(640, 900)], [(240, 420), (1100, 1300)]]) +
                    [[420, 460, 460, 580], [1080, 460, 1120, 580]],
 "limbo": lambda: [[700, 420, 840, 600], [420, 200, 460, 420], [1080, 600, 1120, 840], [1080, 200, 1120, 420],
                   [420, 600, 460, 840], [560, 760, 980, 800], [560, 220, 980, 260]],
 "plea": lambda: [[768 - 150, 512 - 40, 768 + 150, 512 + 10], [300, 250, 420, 420], [1120, 600, 1240, 780],
                  [1120, 250, 1240, 420], [300, 600, 420, 780]],
 "warren": lambda: [[260, 300, 520, 334], [260, 300, 294, 560], [520, 128, 554, 520], [740, 480, 774, 896],
                    [980, 128, 1014, 560], [1180, 420, 1214, 896], [300, 720, 560, 754], [860, 720, 1100, 754]],
 "faces": lambda: [[520, 300, 640, 720], [900, 300, 1020, 720], [700, 128, 840, 240], [700, 790, 840, 896],
                   [220, 470, 340, 560], [1200, 470, 1320, 560]],
 "founder": lambda: [[1180, 260, 1240, 760], [1240, 260, 1400, 300], [1240, 720, 1400, 760],
                     [560, 300, 760, 340], [560, 690, 760, 730], [300, 470, 420, 560]],
 "tunnels": lambda: [[200, 330, 640, 370], [420, 640, 900, 680], [760, 128, 800, 420], [1060, 380, 1100, 896],
                     [1100, 560, 1360, 600]],
 "veins": lambda: [[300, 220, 520, 300], [700, 180, 900, 250], [1100, 260, 1300, 340], [240, 560, 420, 640],
                   [600, 480, 860, 560], [1040, 600, 1260, 680], [480, 780, 700, 850], [900, 800, 1120, 870]],
 "bridge": lambda: [[96, 300, 560, 340], [96, 690, 560, 730], [980, 300, 1440, 340], [980, 690, 1440, 730],
                    [700, 128, 740, 300], [800, 730, 840, 896]],
 "gate": lambda: [[640, 128, 680, 360], [640, 660, 680, 896], [860, 128, 900, 360], [860, 660, 900, 896],
                  [680, 330, 860, 370], [300, 470, 460, 560], [1080, 470, 1240, 560]],
 "ash": lambda: rooms_v([400, 760, 1120], [[(640, 800)], [(180, 340)], [(460, 620)]]) +
                [[520, 480, 760, 514], [880, 300, 1120, 334], [200, 420, 400, 454]],
 "court": lambda: [[600, 380, 940, 640], [300, 200, 460, 240], [1080, 790, 1240, 830], [300, 790, 460, 830],
                   [1080, 200, 1240, 240], [200, 480, 240, 560], [1300, 480, 1340, 560]],
 "coffins": lambda: rooms_v([560, 1000], [[(200, 360), (660, 820)], [(200, 360), (660, 820)]]) +
                    [[640, 470, 920, 510]],
 "sanctum": lambda: [[768 - 260, 512 - 210, 768 - 220, 512 + 210], [768 + 220, 512 - 210, 768 + 260, 512 + 210],
                     [768 - 260, 512 - 250, 768 - 80, 512 - 210], [768 + 80, 512 - 250, 768 + 260, 512 - 210],
                     [768 - 260, 512 + 210, 768 - 80, 512 + 250], [768 + 80, 512 + 210, 768 + 260, 512 + 250],
                     [300, 220, 420, 300], [1120, 730, 1260, 810]],
}

CIRCLES = {
 "alley": [(768, 512, 34, 30, "brazier")],
 "market": [(768, 512, 50, 42, "fountain")],
 "conduits": [(620, 512, 26, 24, "pillar"), (960, 300, 26, 24, "pillar")],
 "vaults": [(760, 300, 26, 24, "pillar"), (760, 730, 26, 24, "pillar")],
 "archway": [(768, 512, 60, 50, "altar")],
 "receiving": [(768, 330, 30, 26, "altar"), (768, 690, 30, 26, "altar")],
 "furnace": [(768, 512, 70, 58, "brazier")],
 "trail": [(768, 380, 40, 34, "altar")],
 "warehouse": [(768, 512, 60, 50, "cistern")],
 "civic": [(768, 512, 46, 40, "fountain")],
 "sewer": [(770, 512, 56, 48, "cistern")],
 "sunken": [(760, 500, 40, 34, "cistern")],
 "granny": [(768, 250, 34, 30, "brazier"), (768, 780, 34, 30, "brazier")],
 "outpost": [(768, 512, 44, 38, "brazier")],
 "limbo": [(300, 512, 40, 36, "pillar"), (1240, 512, 40, 36, "pillar")],
 "plea": [(768, 400, 40, 60, "altar")],
 "warren": [(640, 300, 30, 26, "pillar")],
 "faces": [(768, 512, 40, 36, "brazier")],
 "founder": [(900, 512, 34, 30, "altar")],
 "tunnels": [(560, 500, 30, 26, "pillar"), (900, 300, 30, 26, "pillar")],
 "veins": [(768, 512, 36, 30, "brazier")],
 "bridge": [(768, 512, 30, 26, "brazier")],
 "gate": [(768, 512, 44, 40, "altar")],
 "ash": [(600, 700, 30, 26, "pillar"), (960, 300, 30, 26, "pillar")],
 "court": [(768, 250, 36, 32, "altar")],
 "coffins": [(768, 512, 30, 60, "altar")],
 "sanctum": [(768, 512, 54, 46, "altar")],
}

# ---------------------------------------------------------------- biomes
def pal(style, bg, fb, fa, facc, wt, wf, wtr, tint, rain, rc, l1, l2):
    return dict(backdrop=None, style=style, bgColor=bg, floorBase=fb, floorAlt=fa, floorAccent=facc,
                wallTop=wt, wallFace=wf, wallTrim=wtr, ambientTint=tint, rain=rain, rainColor=rc,
                lanternColor=l1, lanternSecondary=l2)

BIOMES = {
 "hive2": pal("hive", "#080a15", "#1b1f2c", "#222737", "#11141d", "#3b4154", "#272b3a", "#7d6a52", "#0d162c36", True, "#c6e2ff", "#ff861e", "#ff8328"),
 "hive3": pal("hive", "#0b0a14", "#24202a", "#2c2733", "#171420", "#4a3f4c", "#2f2833", "#b0864e", "#1a10243a", True, "#d6c6ff", "#ffb347", "#c46bff"),
 "hive4": pal("hive", "#070b14", "#1a2230", "#202a3a", "#101722", "#36465c", "#23303f", "#6f8aa8", "#0a1830 40".replace(" ", ""), True, "#bfe3ff", "#7fd4ff", "#ff9a38"),
 "tombs": pal("tombs", "#090812", "#1e1a28", "#262134", "#14111c", "#3a334a", "#241f31", "#6b5d80", "#120c2240", False, "#c6e2ff", "#ff9234", "#d95b26"),
 "tombs2": pal("tombs", "#07060f", "#1a1726", "#211d30", "#110f1a", "#332c45", "#201b2e", "#8a6fc0", "#160a2c48", False, "#c6e2ff", "#9d7bff", "#d95b26"),
 "mortuary": pal("mortuary", "#0a0c12", "#22262e", "#2b303a", "#171a21", "#494f5c", "#2d323d", "#8f8574", "#10162444", False, "#c6e2ff", "#ffd27a", "#b88a44"),
 "mortuary2": pal("mortuary", "#0d0908", "#26211e", "#302925", "#1a1513", "#4f4640", "#332b27", "#b06a3a", "#2a120c40", False, "#c6e2ff", "#ff7a2a", "#b88a44"),
 "rag": pal("rag", "#0a0b0a", "#23241c", "#2b2c22", "#171812", "#454636", "#2c2d22", "#8a8456", "#1a1c0c3c", True, "#cfe0b0", "#d8c25a", "#7a8f3a"),
 "rag2": pal("rag", "#070a0b", "#1c2524", "#232e2c", "#121a19", "#3a4a46", "#243230", "#6f9a86", "#0c201a40", False, "#cfe0b0", "#5fd6a0", "#d8c25a"),
 "civic": pal("civic", "#0b0c14", "#262634", "#2f2f40", "#1a1a26", "#4c4a60", "#302f42", "#c0a468", "#14122a36", False, "#c6e2ff", "#ffd27a", "#fff0b0"),
 "sewers": pal("sewers", "#061012", "#17292a", "#1e3434", "#0e1d1e", "#2f4a48", "#1c3030", "#6b8f7a", "#081c1a40", True, "#8be0c8", "#ffb84d", "#4fd6a7"),
 "buried": pal("buried", "#08090c", "#1f2024", "#27282d", "#141518", "#3d3e46", "#27282f", "#6e6a5e", "#10101440", True, "#b9c6d8", "#e0a050", "#8a7a60"),
 "buried2": pal("buried", "#0a080d", "#221d26", "#2a2430", "#16121a", "#433a4c", "#2b2532", "#9a6fa0", "#1c0e2440", False, "#b9c6d8", "#c77dff", "#e0a050"),
 "gith": pal("gith", "#0b0712", "#241a2e", "#2c2138", "#170f20", "#4a3658", "#2f2238", "#c0504a", "#240a1c40", False, "#c6e2ff", "#ff5a4a", "#c77dff"),
 "limbo": pal("gith", "#070a12", "#1c2233", "#232a3e", "#121725", "#3a4560", "#252d42", "#7fb0d8", "#0c1a3044", False, "#c6e2ff", "#8fd8ff", "#d0f0ff"),
 "under": pal("cavern", "#06060a", "#1a1820", "#211e28", "#100f15", "#34303e", "#211e29", "#5e566e", "#08060e48", False, "#c6e2ff", "#b08cff", "#6a4fa0"),
 "under2": pal("cavern", "#070806", "#1c1e18", "#24261e", "#12140f", "#383a30", "#24261f", "#7a7450", "#0c0e0844", False, "#c6e2ff", "#c8b060", "#6a7a40"),
 "under3": pal("cavern", "#080708", "#201c1c", "#282323", "#151212", "#403838", "#2a2424", "#8a7060", "#100a0a44", False, "#c6e2ff", "#ff9a50", "#b08cff"),
 "under4": pal("cavern", "#0a0606", "#241a1a", "#2d2020", "#170f0f", "#4a3030", "#301f1f", "#c0483a", "#2a0808 48".replace(" ", ""), False, "#c6e2ff", "#ff4a30", "#ff9a50"),
 "xorn": pal("mine", "#080706", "#221e18", "#2a251e", "#16130f", "#443c30", "#2c261e", "#a08458", "#140e0840", False, "#c6e2ff", "#ffc164", "#a08458"),
 "xorn2": pal("mine", "#06080a", "#1a2026", "#212930", "#101519", "#36424c", "#222c34", "#9fc4d8", "#08141c44", False, "#c6e2ff", "#bfe8ff", "#ffc164"),
 "bridge": pal("bridge", "#070812", "#1c1e30", "#23263c", "#121424", "#3a3e5c", "#252842", "#8a90d0", "#0a0c2c44", False, "#c6e2ff", "#a0b8ff", "#ffffff"),
 "deadgate": pal("dead", "#08080a", "#1e1e22", "#26262b", "#131316", "#3c3c44", "#26262c", "#7a7a86", "#0c0c1044", False, "#c6e2ff", "#9fd0c0", "#7a7a86"),
 "dead": pal("dead", "#090909", "#222120", "#2a2927", "#161514", "#42403c", "#2b2a27", "#8c8474", "#10100c40", False, "#c6e2ff", "#cfe0b0", "#8c8474"),
 "court": pal("dead", "#08080c", "#201f26", "#282730", "#141318", "#403e4c", "#292833", "#a89cc0", "#100e1c44", False, "#c6e2ff", "#d8ccff", "#9fd0c0"),
 "tomb": pal("ancient", "#070608", "#1e1a1c", "#262123", "#131012", "#3c3438", "#262023", "#a89060", "#0e0a0c48", False, "#c6e2ff", "#ffd27a", "#a89060"),
 "sanctum": pal("ancient", "#060a08", "#18221c", "#1e2a22", "#0f1612", "#34463a", "#21302a", "#7fd6a0", "#08180e48", False, "#c6e2ff", "#7fffc0", "#ffd27a"),
}

def lanterns(seed):
    rnd = random.Random(seed)
    pts = []
    for gx in (200, 480, 768, 1060, 1340):
        for gy in (190, 512, 830):
            pts.append([gx + rnd.randint(-40, 40), gy + rnd.randint(-30, 30)])
    return pts

# ---------------------------------------------------------------- map specs
# enemies: list of (archetype, display name, overrides)
E = lambda t, n=None, **kw: dict({"type": t, "name": n} if n else {"type": t}, **kw)

MAPS = [
 dict(n=2, file="02-hive-ward-2.json", layout="alley", biome="hive2", region="SIGIL · HIVE WARD",
      title="Hive Ward: Grimblade Alley", subtitle="Nux, the Grimblades and a Necromancer of Gristral",
      intro="Kaedryn falls in beside Kaldreth as Nux and the Grimblades close off the rain-slick alleys.",
      winTitle="Alley cleared", win="The Grimblades scatter. Dar'gath, a gith monk, steps from the shadows and offers to fight at Kaldreth's side.",
      recruits="dargath", door=None,
      enemies=[E("tough","Grimblade Thug"),E("tough","Grimblade Thug"),E("tough","Nux of the Grimblades",hp=5,xp=30),E("rat"),E("rat"),
               E("imp"),E("cultist","Gristral's Undead Warrior"),E("cultist","Gristral's Undead Warrior"),E("cultist","Necromancer of Gristral",hp=7,xp=55,style="ranged",range=190,aggro=240)],
      trinket="sigil_token"),
 dict(n=3, file="03-hive-ward-3.json", layout="market", biome="hive3", region="SIGIL · HIVE WARD",
      title="Hive Ward: Lantern Market", subtitle="Lantern light over the Copper Ladle district",
      intro="Lanterns sway over the market lanes near the Copper Ladle Soup Kitchen. A glowing door leads to The Last Cup.",
      winTitle="Market secured", win="The market falls quiet. Thorne Thunderhoof, a bariaur bard, trots up with a song and joins the party.",
      recruits="thorne", door=dict(kind="tavern", label="The Last Cup", id="the-last-cup", keeper="Bramwell",
        flavor="The party's early home in the Hive: cheap ale, lantern oil, and a rented room (left, left, right — don't open the other door).",
        stock=["bandage","whetstone","kaedryn_manual","dargath_manual"]),
      enemies=[E("tough"),E("tough"),E("rat"),E("rat"),E("imp"),E("imp"),E("cultist","Alley Bravo"),E("tough","Market Enforcer",hp=5)],
      trinket="sigil_token"),
 dict(n=4, file="04-hive-ward-4.json", layout="conduits", biome="hive4", region="SIGIL · HIVE WARD",
      title="Hive Ward: Dabus Conduits", subtitle="Pellas's escort through Terista's alleys",
      intro="Escorting the witness Pellas Drovan through the Dabus conduits, the party walks into Terista's mercenaries.",
      winTitle="Pellas delivered", win="Pellas is safe. Cog, a modron fixer, and SecUnit, its steel defender, offer their services — in exchange for 'doing violence' on their behalf.",
      recruits="cog", door=dict(kind="tavern", label="Cinder & Cask", id="cinder-and-cask", keeper="Bruscilla",
        flavor="Warm hearthfire and spiced cider. Bruscilla keeps sharp blades and sturdy charms behind the bar.",
        stock=["bandage","whetstone","planar_ward","kaedryn_manual","dargath_manual","thorne_manual"]),
      enemies=[E("tough","Terista's Mercenary"),E("tough","Terista's Mercenary"),E("tough","Terista's Mercenary",hp=5),E("rat"),
               E("imp"),E("cultist","Fine-Print Thug"),E("imp","Terista's Lookout"),E("cultist")],
      trinket="sigil_token"),
 dict(n=5, file="05-belgroth-tombs-1.json", layout="vaults", biome="tombs", region="SIGIL · CATACOMBS",
      title="Belgroth Tombs: Sealed Vaults", subtitle="Krixx's missing-persons job beneath the Hive",
      intro="Krixx of the Copper Ladle sent the party to find seven missing regulars, Needa among them, in the sealed Belgroth vaults.",
      winTitle="Vaults searched", win="The vaults are quiet, but something deeper in the tombs is trying to open a door.",
      recruits=None, door=dict(kind="camp", label="Vault Keeper's Camp", id="vault-keepers-camp", keeper="Old Vault Keeper",
        flavor="A guttering campfire between sealed family vaults. Someone left supplies here long ago.",
        stock=["bandage","whetstone","planar_ward","thorne_manual","cog_manual"]),
      enemies=[E("shadow"),E("shadow"),E("shadow"),E("vargouille"),E("vargouille"),E("cultist","Tomb Robber"),E("cultist","Tomb Robber"),E("shadow"),E("vargouille")],
      trinket="tomb_seal"),
 dict(n=6, file="06-belgroth-tombs-2.json", layout="archway", biome="tombs2", region="SIGIL · CATACOMBS",
      title="Belgroth Tombs: The Portal Archway", subtitle="A shadow demon claws at the dark door",
      intro="A shadow demon claws at the portal archway. The Quiet Prince of the Dead Nation warns against Undersigil — but says Kaldreth may be of use to his people.",
      winTitle="Archway sealed", win="The shadow demon dissolves. Emeril's dream returns: find Mother Husk, deep beneath Sigil.",
      recruits=None, door=dict(kind="camp", label="Archway Watch Camp", id="archway-watch-camp", keeper="Dustman Watcher",
        flavor="A small camp beside the portal archway, watched by a silent Dustman.",
        stock=["bandage","planar_ward","kaedryn_manual","dargath_manual","cog_manual"]),
      enemies=[E("shadow"),E("shadow"),E("vargouille"),E("vargouille"),E("fiend","Shadow Demon",hp=8,xp=70,power=3),E("cultist","Gristral's Cultist"),
               E("shadow"),E("vargouille"),E("fiend")],
      trinket="tomb_seal"),
 dict(n=7, file="07-mortuary-1.json", layout="receiving", biome="mortuary", region="SIGIL · MORTUARY",
      title="The Mortuary: Receiving Halls", subtitle="Disguised as Dustmen among the dead",
      intro="Disguised as Dustmen, the party slips through the Mortuary receiving halls past silent guardians and bone constructs.",
      winTitle="Receiving halls cleared", win="The halls are clear. Factoral Vesper's ledger lies somewhere deeper inside.",
      recruits=None, door=dict(kind="tavern", label="The Gathering Dust", id="gathering-dust", keeper="Imerissa",
        flavor="The Dustmen's quiet hall. Imerissa speaks softly of the Source, and a Limbo portal hides somewhere inside.",
        stock=["bandage","whetstone","planar_ward","thorne_manual","cog_manual"]),
      enemies=[E("dustman"),E("dustman"),E("dustman"),E("bone"),E("bone"),E("fiend"),E("dustman"),E("bone"),E("fiend")],
      trinket="dustman_badge"),
 dict(n=8, file="08-mortuary-2.json", layout="furnace", biome="mortuary2", region="SIGIL · MORTUARY",
      title="The Mortuary: Vesper's Ledger & Furnace", subtitle="The furnace portal to Oinos",
      intro="Past the Mortuary furnace — a portal to Oinos in the plains of Hades — necrotic wardens guard Vesper's ledger.",
      winTitle="Ledger recovered", win="Vesper is expelled. Ocosc, an earth genasi, joins the party as they leave the Mortuary.",
      recruits="ocosc", door=dict(kind="camp", label="Mortuary Alcove Camp", id="mortuary-alcove-camp", keeper="Bremner",
        flavor="A hidden alcove behind the receiving shelves, where Bremner lets the party rest out of sight.",
        stock=["bandage","planar_ward","kaedryn_manual","dargath_manual","thorne_manual","cog_manual"]),
      enemies=[E("dustman"),E("dustman"),E("bone","Necrotic Warden",hp=6),E("bone","Necrotic Warden",hp=6),E("bone"),E("fiend"),E("fiend"),
               E("dustman","Vesper's Guard",hp=6),E("bone"),E("fiend")],
      trinket="dustman_badge"),
 dict(n=9, file="09-rag-pickers-1.json", layout="trail", biome="rag", region="SIGIL · RAG PICKER'S SQUARE",
      title="Rag Picker's Square: Lennik's Trail", subtitle="The Priest of Moander and his rot cultists",
      intro="Following Lennik's trail through Rag Picker's Square, the party meets the Priest of Moander and his rot cultists.",
      winTitle="Trail followed", win="The Priest of Moander trades Lennik's bundle for a bottle of strange green goo.",
      recruits=None, door=dict(kind="tavern", label="Murge's Apothecary", id="murges-apothecary", keeper="Murge",
        flavor="Shelves of bottles and bitter smells. Murge wants Razorvine Sap, Refined Dustman Ash, Condensed Portal Soot and fresh Hive Sludge Culture.",
        stock=["bandage","planar_ward","whetstone","ocosc_manual","cog_manual"]),
      enemies=[E("cultist","Rot Cultist"),E("cultist","Rot Cultist"),E("cultist","Rot Cultist"),E("ooze","Rot Slime",hp=5),E("ooze","Rot Slime",hp=5),
               E("cultist","Priest of Moander",hp=8,xp=70),E("rat"),E("rat"),E("cultist","Rot Cultist")],
      trinket="moander_idol"),
 dict(n=10, file="10-rag-pickers-2.json", layout="warehouse", biome="rag2", region="SIGIL · RAG PICKER'S SQUARE",
      title="Rag Picker's Square: The Warehouse", subtitle="The warehouse ooze and Talvert Marm's ambush",
      intro="Inside the Rag Picker's warehouse a great ooze waits — and Talvert Marm's ambush is close behind.",
      winTitle="Warehouse cleared", win="Talvert Marm falls, claiming Sergeant Nameth was in on it. The Harmonium bounty is paid.",
      recruits=None, door=dict(kind="tavern", label="Talok's Bits and Bobs", id="taloks-bits", keeper="Talok",
        flavor="Talok's Needs and Things: oddments, charms and salvage stacked to the rafters.",
        stock=["bandage","whetstone","planar_ward","kaedryn_manual","ocosc_manual"]),
      enemies=[E("ooze"),E("ooze","Warehouse Ooze",hp=7),E("tough","Talvert's Ambusher"),E("tough","Talvert's Ambusher"),E("cultist","Talvert Marm",hp=9,xp=80,power=3),
               E("rat"),E("imp"),E("tough","Talvert's Ambusher"),E("ooze")],
      trinket="moander_idol"),
 dict(n=11, file="11-clerks-ward.json", layout="civic", biome="civic", region="SIGIL · CLERK'S WARD",
      title="Clerk's Ward: Broken Portal & Civic Lanes", subtitle="Doomguard raiders and a night hag after the compass",
      intro="Seris delivered the planar compass from the Broken Portal. Now Doomguard raiders and the night hag Auntie Ashcrow want it.",
      winTitle="Compass safe", win="Auntie Ashcrow flees, dropping the Gem of Spell Echoes. The compass is safe — for now.",
      recruits=None, door=dict(kind="tavern", label="Smoldering Corpse Bar", id="smoldering-corpse", keeper="Barkis",
        flavor="The floating embers of Ignus light every mug in this famous bar near Harmonium headquarters.",
        stock=["bandage","whetstone","planar_ward","dargath_manual","ocosc_manual","cog_manual"]),
      enemies=[E("tough","Doomguard Raider"),E("tough","Doomguard Raider"),E("tough","Doomguard Raider",hp=5),E("cultist","Doomguard Raider"),
               E("fiend","Auntie Ashcrow",hp=8,xp=75),E("planar_imp"),E("planar_imp"),E("imp"),E("tough","Doomguard Raider")],
      trinket="modron_cog"),
 dict(n=12, file="12-sigil-sewers.json", layout="sewer", biome="sewers", region="SIGIL · SEWERS",
      title="Sigil Sewers: The Cleansifier", subtitle="Otyugh, water elemental and sewer rats",
      intro="Below the streets, Cog repairs the Dabus cleansifier while an otyugh, a water elemental and swarms of sewer rats close in.",
      winTitle="Cleansifier repaired", win="The cleansifier churns again. A silent Dabus gives Cog the Medallion of the Silent Mason.",
      recruits=None, door=dict(kind="camp", label="Dabus Maintenance Alcove", id="dabus-alcove", keeper="Silent Dabus",
        flavor="A dry alcove beside the cleansifier, where floating Dabus words only Cog can see drift overhead.",
        stock=["bandage","planar_ward","whetstone","thorne_manual","ocosc_manual"]),
      enemies=[E("ooze","Otyugh",hp=9,xp=80,power=3),E("shadow","Water Elemental",hp=6,style="melee"),E("rat","Sewer Rat"),E("rat","Sewer Rat"),
               E("rat","Sewer Rat"),E("wererat"),E("ooze"),E("planar_imp"),E("rat","Sewer Rat")],
      trinket="silverite_shard"),
 dict(n=13, file="13-buried-village-1.json", layout="sunken", biome="buried", region="SIGIL · BURIED VILLAGE",
      title="Buried Village: Sunken Lanes", subtitle="Vex Lemant's turf — password: 'Down below'",
      intro="Down the sunken lanes of the Buried Village, on Vex Lemant's turf, alley cutthroats test every newcomer.",
      winTitle="Lanes cleared", win="Vex Lemant offers a job: find his lost crew somewhere down in Undersigil.",
      recruits=None, door=dict(kind="tavern", label="Hearth and the Howl Inn", id="hearth-and-howl", keeper="Rindra",
        flavor="Rindra, a guardinal, keeps a warm inn at the edge of the Buried Village.",
        stock=["bandage","whetstone","planar_ward","kaedryn_manual","ocosc_manual"]),
      enemies=[E("tough","Alley Cutthroat"),E("tough","Alley Cutthroat"),E("tough","Alley Cutthroat"),E("cultist","Alley Cutthroat"),
               E("wererat"),E("rat"),E("imp"),E("tough","Alley Cutthroat",hp=5),E("wererat")],
      trinket="sigil_token"),
 dict(n=14, file="14-buried-village-2.json", layout="granny", biome="buried2", region="SIGIL · BURIED VILLAGE",
      title="Buried Village: Granny's Quarter", subtitle="Planar hounds and shadow stalkers",
      intro="Near Granny Gristlebones' tattoo parlor, planar hounds and shadow stalkers prowl the quarter.",
      winTitle="Quarter cleared", win="Granny Gristlebones offers her Bonescribe Marks — for a price.",
      recruits=None, door=dict(kind="tavern", label="Granny Gristlebones' Parlor", id="grannys-parlor", keeper="Granny Gristlebones",
        flavor="A green hag's tattoo parlor: ink, bone needles, and charms tucked between the jars.",
        stock=["bandage","planar_ward","whetstone","dargath_manual","thorne_manual","ocosc_manual"]),
      enemies=[E("wererat","Planar Hound",hp=5),E("wererat","Planar Hound",hp=5),E("shadow","Shadow Stalker"),E("shadow","Shadow Stalker"),
               E("shadow","Shadow Stalker"),E("fiend"),E("tough","Alley Cutthroat"),E("wererat","Planar Hound"),E("shadow","Shadow Stalker")],
      trinket="sigil_token"),
 dict(n=15, file="15-githyanki-hideout-1.json", layout="outpost", biome="gith", region="SIGIL · GITHYANKI HIDEOUT",
      title="Githyanki Hideout: Astral Outpost", subtitle="Githyanki raiders and a red slaad",
      intro="Githyanki blood hunters hold an astral outpost. A red slaad lurks among them, carrying a curse.",
      winTitle="Outpost taken", win="The outpost falls. Somewhere ahead, Larthreel and her daughter Zoomria are held captive.",
      recruits=None, door=dict(kind="camp", label="Astral Rift Camp", id="astral-rift-camp", keeper="Nothum",
        flavor="A camp beside a shimmering astral rift. Nothum studies his map of the Outlands.",
        stock=["bandage","whetstone","planar_ward","cog_manual","ocosc_manual"]),
      enemies=[E("cultist","Githyanki Raider",hp=5),E("cultist","Githyanki Raider",hp=5),E("cultist","Githyanki Raider"),E("tough","Githyanki Knight",hp=7,xp=60),
               E("fiend","Red Slaad",hp=8,xp=75,power=3),E("planar_imp"),E("planar_imp"),E("cultist","Githyanki Raider"),E("imp")],
      trinket="astral_shard"),
 dict(n=16, file="16-githyanki-hideout-2.json", layout="limbo", biome="limbo", region="SIGIL · GITHYANKI HIDEOUT",
      title="Githyanki Hideout: Limbo Gate", subtitle="Rescuing Larthreel and Zoomria",
      intro="At the Limbo gate, githyanki guards surround Larthreel and her daughter Zoomria.",
      winTitle="Mother and child freed", win="Larthreel and Zoomria escape through the portal toward Limbo. One of Many, a myconid druid, joins the party.",
      recruits="one-of-many", door=dict(kind="camp", label="Rift Watch Camp", id="rift-watch-camp", keeper="Larthreel's Guide",
        flavor="A quiet camp near the Limbo gate, where the rift light flickers silver.",
        stock=["bandage","planar_ward","whetstone","kaedryn_manual","dargath_manual","ocosc_manual","cog_manual"]),
      enemies=[E("cultist","Githyanki Guard",hp=5),E("cultist","Githyanki Guard",hp=5),E("tough","Githyanki Knight",hp=7),E("fiend","Red Slaad",hp=8),
               E("planar_imp"),E("fiend"),E("cultist","Githyanki Guard"),E("shadow"),E("planar_imp"),E("cultist","Githyanki Guard")],
      trinket="astral_shard"),
 dict(n=17, file="17-undersigil-1.json", layout="plea", biome="under", region="UNDERSIGIL",
      title="Undersigil: The Plea Statue", subtitle="Necrotic webs and cave lurkers",
      intro="Descending into Undersigil, the party passes the plea statue, where necrotic webs and cave lurkers wait in the dark.",
      winTitle="Plea statue passed", win="The webs burn away. Somewhere below, a planar rift may chime with a rare chance.",
      recruits=None, door=dict(kind="camp", label="Plea Statue Camp", id="plea-statue-camp", keeper="Undersigil Pilgrim",
        flavor="A small camp at the foot of the plea statue. Someone carved 'Justice is punishment!' into the stone.",
        stock=["bandage","whetstone","planar_ward","ocosc_manual","many_manual"]),
      enemies=[E("shadow","Necrotic Web"),E("shadow","Necrotic Web"),E("shadow","Necrotic Web"),E("wererat","Cave Lurker",hp=5),E("wererat","Cave Lurker",hp=5),
               E("vargouille"),E("fiend"),E("wererat","Cave Lurker"),E("shadow","Necrotic Web")],
      trinket="ledger_rubbing"),
 dict(n=18, file="18-undersigil-2.json", layout="warren", biome="under2", region="UNDERSIGIL",
      title="Undersigil: Wererat Warren", subtitle="Wererats and Vex's lost crew",
      intro="A trail of arrows leads to Vex Lemant's lost crew. Wererats killed them and took their bag of holding.",
      winTitle="Warren cleared", win="Vex's crew is avenged. The bag of holding is the party's payment.",
      recruits=None, door=dict(kind="camp", label="Lost Crew's Camp", id="lost-crew-camp", keeper="Vex's Scout",
        flavor="The abandoned camp of Vex's crew, arrows still scratched into the walls.",
        stock=["bandage","planar_ward","whetstone","kaedryn_manual","many_manual"]),
      enemies=[E("wererat"),E("wererat"),E("wererat"),E("wererat","Wererat Brute",hp=6),E("wererat","Wererat Brute",hp=6),E("rat"),E("rat"),
               E("shadow"),E("wererat"),E("wererat")],
      trinket="ledger_rubbing"),
 dict(n=19, file="19-undersigil-3.json", layout="faces", biome="under3", region="UNDERSIGIL",
      title="Undersigil: Two Great Stone Faces", subtitle="Ledger stone guardians and Abyssal imps",
      intro="Between two great stone faces rests the Ledger stone. Its guardians and Abyssal imps defend it.",
      winTitle="Ledger stone claimed", win="The Ledger stone whispers once a day: 'What have I overlooked?'",
      recruits=None, door=dict(kind="camp", label="Stone Face Camp", id="stone-face-camp", keeper="Stone Face Hermit",
        flavor="A camp beneath the gaze of the two great stone faces.",
        stock=["bandage","whetstone","planar_ward","dargath_manual","ocosc_manual","many_manual"]),
      enemies=[E("bone","Ledger Stone Guardian",hp=7),E("bone","Ledger Stone Guardian",hp=7),E("planar_imp","Abyssal Imp"),E("planar_imp","Abyssal Imp"),
               E("planar_imp","Abyssal Imp"),E("fiend"),E("shadow"),E("bone"),E("planar_imp","Abyssal Imp")],
      trinket="ledger_rubbing"),
 dict(n=20, file="20-undersigil-4.json", layout="founder", biome="under4", region="UNDERSIGIL",
      title="Undersigil: The Founder's Door", subtitle="Unbound cultists and a Hezrou from the Abyss",
      intro="At the Founder's door, the Unbound clash with the Finalists. The door opens onto the Abyss, and a Hezrou steps through.",
      winTitle="Founder's door sealed", win="The Hezrou falls. Sister Caldress buys the door's portal key, and the party takes a Staff of the Unbound.",
      recruits=None, door=dict(kind="camp", label="Founder's Door Camp", id="founders-door-camp", keeper="Sister Caldress",
        flavor="A Finalist camp by the Founder's door, where the air smells of the Abyss.",
        stock=["bandage","planar_ward","whetstone","thorne_manual","cog_manual","many_manual"]),
      enemies=[E("cultist","Unbound Cultist",hp=5),E("cultist","Unbound Cultist",hp=5),E("cultist","Unbound Cultist"),E("cultist","Vero's Follower"),
               E("fiend","Hezrou",hp=12,xp=120,power=3,r=16),E("planar_imp","Abyssal Imp"),E("planar_imp","Abyssal Imp"),E("cultist","Unbound Cultist"),E("bone"),E("fiend")],
      trinket="ledger_rubbing"),
 dict(n=21, file="21-xorn-mine-1.json", layout="tunnels", biome="xorn", region="UNDERSIGIL · XORN MINE",
      title="Xorn Mine: Hacketh's Tunnels", subtitle="Carrion crawlers and tunnel stalkers",
      intro="In the miner Hacketh's tunnels, carrion crawlers and tunnel stalkers hunt in the dark.",
      winTitle="Tunnels cleared", win="Hacketh points deeper into the mine, where a young xorn is trapped.",
      recruits=None, door=dict(kind="camp", label="Hacketh's Mining Camp", id="hacketh-camp", keeper="Hacketh",
        flavor="Hacketh's mining camp: lanterns, picks, and a kettle that never stops boiling.",
        stock=["bandage","whetstone","planar_ward","kaedryn_manual","ocosc_manual","many_manual"]),
      enemies=[E("wererat","Carrion Crawler",hp=5),E("wererat","Carrion Crawler",hp=5),E("ooze","Carrion Crawler",hp=6),E("shadow","Tunnel Stalker"),
               E("shadow","Tunnel Stalker"),E("shadow","Tunnel Stalker"),E("bone"),E("wererat","Carrion Crawler"),E("imp")],
      trinket="silverite_shard"),
 dict(n=22, file="22-xorn-mine-2.json", layout="veins", biome="xorn2", region="UNDERSIGIL · XORN MINE",
      title="Xorn Mine: Silverite Veins", subtitle="Rescue the Xornlet from the voidstone elementals",
      intro="Silverite veins glitter in the walls. A trapped Xornlet needs rescue from the voidstone elementals.",
      winTitle="Xornlet rescued", win="The Xorn family thanks the party with silverite, voidstone, and a 500 gp ruby.",
      recruits=None, door=dict(kind="camp", label="Xorn Hollow Camp", id="xorn-hollow-camp", keeper="Xorn Elder",
        flavor="A hollow carved by xorn, lined with glinting silverite.",
        stock=["bandage","planar_ward","whetstone","dargath_manual","cog_manual","many_manual"]),
      enemies=[E("bone","Voidstone Elemental",hp=7),E("bone","Voidstone Elemental",hp=7),E("ooze","Voidstone Elemental",hp=7),E("wererat","Carrion Crawler"),
               E("wererat","Carrion Crawler"),E("shadow","Tunnel Stalker"),E("planar_imp"),E("bone","Voidstone Elemental",hp=7),E("shadow","Tunnel Stalker")],
      trinket="silverite_shard"),
 dict(n=23, file="23-trapped-bridge-1.json", layout="bridge", biome="bridge", region="UNDERSIGIL · CROSSING",
      title="Undersigil Crossing: Lightning Bridge", subtitle="Arcane sentinels and an invisible stalker",
      intro="A bridge crackles with lightning traps. Arcane sentinels guard it, and an invisible stalker hunts the crossing.",
      winTitle="Bridge crossed", win="The traps go still. Beyond the bridge, a gate leads onward.",
      recruits=None, door=dict(kind="camp", label="Bridgehead Camp", id="bridgehead-camp", keeper="Crossing Warden",
        flavor="A sheltered camp at the bridgehead, away from the lightning.",
        stock=["bandage","whetstone","planar_ward","thorne_manual","ocosc_manual","many_manual"]),
      enemies=[E("dustman","Arcane Sentinel",hp=6),E("dustman","Arcane Sentinel",hp=6),E("bone","Arcane Sentinel",hp=7),E("shadow","Invisible Stalker",hp=7,xp=70),
               E("planar_imp"),E("planar_imp"),E("fiend"),E("dustman","Arcane Sentinel"),E("shadow","Invisible Stalker")],
      trinket="astral_shard"),
 dict(n=24, file="24-trapped-bridge-2.json", layout="gate", biome="deadgate", region="DEAD NATIONS · GATE",
      title="Gate of the Dead Nations", subtitle="Threshold wraiths and bone archers",
      intro="Through a door, the party finds the Dead Nations. Threshold wraiths and bone archers guard the gate.",
      winTitle="Gate passed", win="A skeleton guard points north, toward the Quiet Prince.",
      recruits=None, door=dict(kind="camp", label="Gatekeeper's Rest", id="gatekeeper-rest", keeper="Skeleton Gatekeeper",
        flavor="A polite skeleton keeps a small rest stop beside the gate.",
        stock=["bandage","planar_ward","whetstone","kaedryn_manual","cog_manual","many_manual"]),
      enemies=[E("shadow","Threshold Wraith",hp=6),E("shadow","Threshold Wraith",hp=6),E("fiend","Threshold Wraith"),E("bone","Bone Archer",style="ranged",range=200),
               E("bone","Bone Archer",style="ranged",range=200),E("bone","Bone Archer",style="ranged",range=200),E("dustman","Skeleton Guard"),E("shadow","Threshold Wraith"),E("bone")],
      trinket="nation_relic"),
 dict(n=25, file="25-dead-nations-1.json", layout="ash", biome="dead", region="DEAD NATIONS",
      title="Dead Nations: Ash Streets", subtitle="Restless dead and Talak's thralls",
      intro="Undead mill about the ash streets, chatting. Talak, a vampire, sends his thralls after the living.",
      winTitle="Ash streets cleared", win="Talak offers a magical ring; Kaldreth politely declines.",
      recruits=None, door=dict(kind="camp", label="Deveirth's Temple Camp", id="deveirth-temple", keeper="Priest Deveirth",
        flavor="An old temple where grey-hooded Priest Deveirth of Thanatos offers rest.",
        stock=["bandage","whetstone","planar_ward","dargath_manual","ocosc_manual","many_manual"]),
      enemies=[E("bone","Restless Dead"),E("bone","Restless Dead"),E("dustman","Restless Dead",hp=5),E("shadow","Restless Ghost"),
               E("cultist","Talak's Thrall",hp=5),E("cultist","Talak's Thrall",hp=5),E("fiend"),E("bone","Restless Dead"),E("shadow","Restless Ghost"),E("bone")],
      trinket="nation_relic"),
 dict(n=26, file="26-dead-nations-2.json", layout="court", biome="court", region="DEAD NATIONS · COURT",
      title="Dead Nations: Quiet Prince's Court", subtitle="Sir Kaldriss's duelists and skeletal knights",
      intro="In the Quiet Prince's court, Sir Kaldriss and his skeletal knights test all who seek the Prince's favor.",
      winTitle="Court honored", win="The Quiet Prince asks for a crystalline heart from an ancient tomb full of guardians.",
      recruits=None, door=dict(kind="camp", label="Quiet Prince's Guest Camp", id="quiet-prince-camp", keeper="Quiet Prince's Steward",
        flavor="A guest camp in the Prince's court, silent but strangely courteous.",
        stock=["bandage","planar_ward","whetstone","thorne_manual","cog_manual","ocosc_manual","many_manual"]),
      enemies=[E("bone","Skeletal Knight",hp=7),E("bone","Skeletal Knight",hp=7),E("bone","Skeletal Knight",hp=7),E("dustman","Sir Kaldriss's Duelist",hp=6),
               E("dustman","Sir Kaldriss's Duelist",hp=6),E("shadow","Court Wraith"),E("bone","Sir Kaldriss",hp=10,xp=100,power=3),E("fiend"),E("bone")],
      trinket="nation_relic"),
 dict(n=27, file="27-ancient-tomb-1.json", layout="coffins", biome="tomb", region="ANCIENT TOMB",
      title="Ancient Tomb: Star-and-Moon Coffins", subtitle="Possessing ghosts and noxious guardians",
      intro="The ancient tomb opens on its own. Three star-and-moon coffins wait, with possessing ghosts and noxious guardians.",
      winTitle="Coffins opened", win="Silver, gold and ancient coins glitter among the coffins — but the crystalline heart is further in.",
      recruits=None, door=dict(kind="camp", label="Tomb Antechamber Camp", id="tomb-antechamber", keeper="Skeleton Archivist",
        flavor="An antechamber where a skeleton archivist records family lines, first regrets, and preferred burials.",
        stock=["bandage","whetstone","planar_ward","kaedryn_manual","dargath_manual","many_manual"]),
      enemies=[E("shadow","Possessing Ghost",hp=6),E("shadow","Possessing Ghost",hp=6),E("fiend","Possessing Ghost"),E("ooze","Noxious Guardian",hp=7),
               E("ooze","Noxious Guardian",hp=7),E("bone","Tomb Guardian",hp=7),E("bone","Tomb Guardian",hp=7),E("shadow","Possessing Ghost"),E("vargouille"),E("bone")],
      trinket="nation_relic"),
 dict(n=28, file="28-ancient-tomb-2.json", layout="sanctum", biome="sanctum", region="ANCIENT TOMB · SANCTUM",
      title="Ancient Tomb: The Crystalline Heart", subtitle="Tomb guardians beyond the star-and-moon coffins",
      intro="Deeper in the tomb, greater undead guard the way to the crystalline heart the Quiet Prince asked for.",
      winTitle="Crystalline heart found", win="The crystalline heart is recovered for the Quiet Prince. Mother Husk's invitation still lies ahead.",
      recruits=None, door=dict(kind="camp", label="Heart Sanctum Camp", id="heart-sanctum-camp", keeper="Tomb Keeper",
        flavor="A still camp beside the sanctum, lit by the green glow of old crystal.",
        stock=["bandage","planar_ward","whetstone","thorne_manual","cog_manual","ocosc_manual","many_manual"]),
      enemies=[E("bone","Tomb Guardian",hp=8),E("bone","Tomb Guardian",hp=8),E("dustman","Greater Undead",hp=7),E("shadow","Incorporeal Guardian",hp=6),
               E("shadow","Incorporeal Guardian",hp=6),E("fiend"),E("ooze","Noxious Guardian",hp=7),E("bone","Tomb Guardian",hp=8),E("cultist","Mother Husk's Ghoul",hp=6),
               E("cultist","Mother Husk's Ghoul",hp=6)],
      trinket="crystalline_shard"),
]

# ---------------------------------------------------------------- geometry helpers (same rules as ward.js)
def blocked(m, x, y, r=0):
    b = m["bounds"]
    if x < b[0] + r or x > b[2] - r or y < b[1] + r or y > b[3] - r: return True
    for c in m["circles"]:
        if ((x - c["x"]) / (c["rx"] + r)) ** 2 + ((y - c["y"]) / (c["ry"] + r)) ** 2 < 1: return True
    for a in m["walls"]:
        if x > a[0] - r and x < a[2] + r and y > a[1] - r and y < a[3] + r: return True
    return False

def reachable(m, start):
    step = 8
    sx, sy = int(start["x"]), int(start["y"])
    seen = {(sx, sy)}
    q = deque([(sx, sy)])
    while q:
        x, y = q.popleft()
        for dx, dy in ((step, 0), (-step, 0), (0, step), (0, -step)):
            nx, ny = x + dx, y + dy
            if (nx, ny) in seen or blocked(m, nx, ny, 12): continue
            seen.add((nx, ny)); q.append((nx, ny))
    return seen

def near_reach(seen, x, y, tol=26):
    return any((x + dx, y + dy) in seen or math.hypot(x + dx - x, y + dy - y) <= tol and not False
               for dx in range(-tol, tol + 1, 8) for dy in range(-tol, tol + 1, 8)
               if min((math.hypot(px - (x + dx), py - (y + dy)) for px, py in [(x + dx, y + dy)]), default=0) == 0 and
               any(math.hypot(sx - (x + dx), sy - (y + dy)) <= 12 for sx, sy in [(_x, _y) for _x, _y in [(x + dx, y + dy)]]))

def is_reach(seen, x, y, tol=20):
    for sx, sy in seen:
        if math.hypot(sx - x, sy - y) <= tol: return True
    return False

def free_spots(m, seen, margin_r, avoid, min_sep):
    spots = []
    b = m["bounds"]
    for y in range(b[1] + 30, b[3] - 30, 20):
        for x in range(b[0] + 30, b[2] - 30, 20):
            if blocked(m, x, y, margin_r): continue
            if not is_reach(seen, x, y, 10): continue
            if any(math.hypot(x - ax, y - ay) < sep for ax, ay, sep in avoid): continue
            spots.append((x, y))
    return spots

def pick(spots, rnd, want, placed, sep):
    out = []
    pool = spots[:]
    rnd.shuffle(pool)
    for (x, y) in pool:
        if len(out) >= want: break
        if all(math.hypot(x - px, y - py) >= sep for px, py in placed + out):
            out.append((x, y))
    if len(out) < want:
        raise SystemExit("not enough space for %d placements" % want)
    return out

def build(spec):
    rnd = random.Random(1000 + spec["n"])
    walls = LAYOUTS[spec["layout"]]()
    circles = [dict(x=c[0], y=c[1], rx=c[2], ry=c[3], kind=c[4]) for c in CIRCLES[spec["layout"]]]
    m = dict(width=W, height=H, bounds=B[:], spawn={"x": 180, "y": 512}, walls=walls, circles=circles)
    # spawn: left side, walkable
    for sx, sy in [(180, 512), (170, 480), (170, 560), (200, 440), (200, 600), (240, 512)]:
        if not blocked(m, sx, sy, 16):
            m["spawn"] = {"x": sx, "y": sy}; break
    seen = reachable(m, m["spawn"])
    spawn = m["spawn"]
    placed = [(spawn["x"], spawn["y"])]
    door = None
    if spec["door"]:
        cands = []
        for (x, y) in free_spots(m, seen, 30, [], 0):
            d = math.hypot(x - spawn["x"], y - spawn["y"])
            if 230 <= d <= 520 and x < 760: cands.append((x, y))
        if not cands:
            cands = [(x, y) for (x, y) in free_spots(m, seen, 30, [], 0) if math.hypot(x - spawn["x"], y - spawn["y"]) >= 230]
        cands.sort(key=lambda p: (abs(p[1] - spawn["y"]) > 160, math.hypot(p[0] - spawn["x"], p[1] - spawn["y"])))
        dx, dy = cands[0]
        d = spec["door"]
        door = {"x": dx, "y": dy, "kind": d["kind"], "label": d["label"]}
        placed.append((dx, dy))
    avoid = [(px, py, 70) for px, py in placed] + [(spawn["x"], spawn["y"], 170)]
    spots = free_spots(m, seen, 18, avoid, 0)
    enemies = spec["enemies"]
    epos = pick(spots, rnd, len(enemies), placed, 78)
    placed += epos
    cpos = pick(spots, rnd, 5, placed, 90)
    placed += cpos
    spos = pick(spots, rnd, 4, placed, 80)
    theme = dict(BIOMES[spec["biome"]])
    theme["lanterns"] = lanterns(spec["n"])
    lvl = {
        "id": spec["file"][:-5],
        "order": spec["n"],
        "region": spec["region"],
        "title": spec["title"],
        "subtitle": spec["subtitle"],
        "introText": spec["intro"],
        "winTitle": spec["winTitle"],
        "winStory": spec["win"],
        "loseTitle": "Kaldreth fell",
        "loseStory": "Sigil is unforgiving. Step aside when an enemy winds up to strike, and let your companion draw attention.",
        "clearBonusXp": 50 + spec["n"] * 10,
        "recruitsCompanion": spec["recruits"],
        "door": door,
        "tavern": None,
        "theme": theme,
        "map": m,
        "enemies": [],
        "chests": [],
        "supplies": [{"x": x, "y": y} for x, y in spos],
    }
    if spec["door"]:
        d = spec["door"]
        lvl["tavern"] = {"id": d["id"], "name": d["label"], "kind": d["kind"], "keeper": d["keeper"], "flavor": d["flavor"], "stock": d["stock"]}
    for i, e in enumerate(enemies):
        ent = dict(e)
        if ent.get("name") is None: ent.pop("name", None)
        ent["x"], ent["y"] = epos[i]
        lvl["enemies"].append(ent)
    for i, (x, y) in enumerate(cpos):
        ch = {"x": x, "y": y, "gold": 14 + spec["n"] + i * 2, "xp": 15 + spec["n"] // 2}
        if i % 2 == 0: ch["trinket"] = spec["trinket"]
        lvl["chests"].append(ch)
    return lvl

def main():
    for spec in MAPS:
        lvl = build(spec)
        with open(os.path.join(OUT, spec["file"]), "w") as f:
            json.dump(lvl, f, indent=2, ensure_ascii=False)
            f.write("\n")
        print("wrote", spec["file"], "walls", len(lvl["map"]["walls"]), "enemies", len(lvl["enemies"]))

if __name__ == "__main__":
    main()

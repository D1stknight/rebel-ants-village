// The Village Builder's pieces (assets/village-builder.js): [group, its name in the list, [[type, name, icon when it has no picture], ...]].
// A new piece: its line here, its picture with tools/gen-builder-pics.mjs (assets/builder/<type>.webp).
window.BUILDER_PIECES = [
  ["hub", "Hub", [
    ["dojo_5", "Thatched Dojos"], ["dojo_6", "Two-Roof Dojo"], ["dojo_7", "Tower Dojo"], ["dojo_9", "Grey-Roof Dojo"], ["hub_inner_door", "Inner Door"], ["hub_comedy_club", "Comedy Club"],
    ["hub_anthony_house", "Ant-Thony's House"], ["shrine_2", "Old Shrine Gate"], ["village_gate", "Village Gate", "🌀"], ["fence_1", "Long Fence"], ["hub_grand_stairs", "Grand Stairs"], ["hub_grand_torii", "Grand Torii"],
    ["hub_stable", "Stable"], ["hub_hall", "Hall of Villages"], ["hub_street", "Main Street"], ["hub_knight", "Knight Statue"], ["hub_knight_base", "Statue Base"], ["hub_square", "Square (steps + stream)"],
    ["hub_red_bridge", "Red Bridge"], ["hub_garden", "Garden Beds"], ["hub_roots", "Great Roots"]
  ]],
  ["samurai", "Samurai", [
    ["sam_giant", "Samurai Giant (statue)"], ["sam_giant_armor", "Samurai Giant: Base"], ["sam_cherry_1", "Cherry Tree 1"], ["sam_cherry_2", "Cherry Tree 2"], ["sam_cherry_3", "Cherry Tree 3"], ["sam_avenue", "Avenue Paving"], ["sam_uplight", "Tree Light"], ["sam_koi_stream", "Koi Stream"], ["sam_great_dojo", "Great Dojo"], ["sam_library", "Library"], ["sam_forge", "Forge"], ["sam_market_stall", "Market Stall"], ["sam_house", "House"], ["sam_gate", "Gatehouse"],
    ["sam_palisade", "Palisade Wall"], ["sam_watchtower", "Watchtower"], ["sam_well", "Well"], ["sam_burrow", "Ant Burrow"], ["sam_banner_pole", "Banner Pole"], ["sam_training_post", "Training Post"],
    ["sam_weapon_rack", "Weapon Rack"], ["sam_stone_lantern", "Stone Lantern"]
  ]],
  ["ronin", "Ronin", [
    ["ronin_bonsai", "Giant Bonsai"], ["ronin_great_dojo", "Training Dojo"], ["ronin_library", "Library (2 floors)"], ["ronin_strategy_hall", "Strategy Hall"], ["ronin_house", "House"], ["ronin_house_large", "House (large)"],
    ["ronin_gate", "Fortress Gate"], ["ronin_wall", "Granite Wall (8 m)"], ["ronin_wall_banner", "Wall + Banner"], ["ronin_lantern_pillar", "Lantern Pillar"], ["ronin_rail", "Railing (4 m)"], ["ronin_well", "Covered Well"],
    ["ronin_dummy", "Wooden Dummy"], ["ronin_banner_pole", "Crimson Banner"], ["ronin_brazier", "Brazier"], ["ronin_shrub", "Shrub"], ["ronin_rock_garden", "Rock Garden"], ["ronin_altar", "Ronin Altar", "⛩"],
    ["ronin_banner", "Ronin Banner", "🚩"], ["ronin_dead_tree", "Dead Tree", "♜"], ["ronin_mist", "Ronin Mist", "〰"], ["ronin_weapon_rack", "Weapon Rack", "⚔"], ["ronin_katana_sigil", "Katana Sigil", "☾"], ["ronin_brazier", "Crimson Brazier"],
    ["ronin_broken_cart", "Broken Cart", "▰"], ["ronin_watch_post", "Watch Post", "▴"]
  ]],
  ["shogun", "Shogun", [
    ["shogun_gold_dragon", "Golden Roof Dragon"], ["shogun_royal_garden", "Royal Garden (53 x 41 m)"], ["shogun_wisteria_arch", "Wisteria Tunnel Bay"], ["shogun_wisteria_tree", "Wisteria Tree"], ["shogun_tall_pole", "Tall Banner Pole"], ["shogun_keep", "Castle Keep"], ["shogun_great_dojo", "Great Dojo"], ["shogun_library", "Library (2 floors)"], ["shogun_strategy_hall", "Strategy Hall"], ["shogun_shrine", "Shrine"], ["shogun_storehouse", "Storehouse"],
    ["shogun_house", "House"], ["shogun_house_large", "House (large)"], ["shogun_gate", "Castle Gate"], ["shogun_inner_gate", "Inner Gate"], ["shogun_wall", "Castle Wall (8 m)"], ["shogun_turret", "Corner Turret"],
    ["shogun_rail", "Railing (4 m)"], ["shogun_bridge", "Arched Bridge"], ["shogun_banner_pole", "Banner Pole"]
  ]],
  ["bushi", "Bushi", [
    ["bushi_signal_tower", "Signal Tower"], ["bushi_back_steps", "Fort Steps"], ["bushi_stone_map", "Stone Map"], ["bushi_command_tent", "Command Tent"], ["bushi_tent", "Tent"], ["bushi_supply_cart", "Supply Cart"],
    ["bushi_war_table", "War Table"], ["bushi_campfire", "Campfire"], ["bushi_flag_pole", "Tall Flag Pole"], ["bushi_signal_bowl", "Signal Bowl"], ["bushi_great_dojo", "Great Dojo"], ["bushi_library", "Library (2 floors)"],
    ["bushi_strategy_hall", "Strategy Hall"], ["bushi_forge", "Forge"], ["bushi_storehouse", "Storehouse"], ["bushi_house", "House (tile)"], ["bushi_house_thatch", "House (thatch)"], ["bushi_gate", "Fortress Gate"],
    ["bushi_wall", "Fortress Wall (8 m)"], ["bushi_tower", "Wall Tower"], ["bushi_banner_frame", "Banner Frame"], ["bushi_banner_pole", "Banner Pole"]
  ]],
  ["buke", "Buke", [
    ["buke_giant", "Buke Giant (statue)"], ["buke_cliff_lord", "Buke Giant: Ledge"], ["buke_cliff_walk", "Cliff Balconies"], ["buke_cliff_window", "Cliff Window"], ["buke_fall_basin", "Waterfall Basin"], ["buke_great_hall", "Great Hall"], ["buke_archive", "Archive (stone base)"], ["buke_strategy_hall", "Strategy Hall"], ["buke_house", "House"], ["buke_gate", "Fortified Gate"], ["buke_banner_pole", "Maroon Banner"],
    ["buke_footbridge", "Stone Footbridge"], ["buke_canal_spout", "Canal Spout"], ["buke_post_lantern", "Post Lantern"], ["buke_tunnel_door", "Tunnel Door"]
  ]],
  ["ashigaru", "Ashigaru", [
    ["ashi_windmill", "Windmill"], ["ashi_windmill_sails", "Windmill Sails (turn)"], ["ashi_rice_terraces", "Rice Terraces"], ["ashi_wheel_frame", "Water Wheel Stand"], ["ashi_water_wheel", "Water Wheel (turns)"], ["ashi_ox_cart", "Ox Cart"], ["ashi_harvest_table", "Harvest Table"], ["ashi_lantern_pole", "Lantern Pole"], ["ashi_great_dojo", "Fort Dojo"], ["ashi_archive", "Archive"], ["ashi_strategy_hall", "Strategy Hall"], ["ashi_house", "House (thatch)"], ["ashi_house_tile", "House (tile)"], ["ashi_house_brown", "House (red tile)"],
    ["ashi_gate", "Tower Gate"], ["ashi_watchtower", "Watchtower"], ["ashi_palisade", "Palisade (8 m)"], ["ashi_palisade_banner", "Palisade + Banner"], ["ashi_bridge", "Moat Bridge (20 m)"], ["ashi_workshop", "Workshop Shed"],
    ["ashi_banner_pole", "Crimson Banner"], ["ashi_barricade", "Barricade"], ["ashi_stake_fence", "Stake Fence (3 m)"], ["ashi_target", "Archery Target"], ["ashi_log_pile", "Log Pile"], ["ashi_lookout_logs", "Log Lookout (climb)"],
    ["ashi_sprout", "Sprout"]
  ]],
  ["kenshi", "Kenshi", [
    ["kenshi_great_dojo", "Kenshi Dojo"], ["kenshi_library", "Library (2 floors)"], ["kenshi_hall", "Strategy Hall"], ["kenshi_house", "House"], ["kenshi_gate", "Gatehouse"], ["kenshi_forge", "Forge"],
    ["kenshi_banner_pole", "Teal Banner"], ["kenshi_sword", "Giant Sword"], ["kenshi_garden", "Garden Bed"], ["kenshi_bamboo", "Bamboo"], ["kenshi_path_gate", "Path Gate"], ["kenshi_old_swords", "Old Swords"],
    ["kenshi_old_swords_b", "Old Swords 2"], ["kenshi_sword_stone", "Sword Stone"], ["kenshi_shrine_isle", "Shrine Island"], ["kenshi_step_stone", "Step Stone"], ["kenshi_lake_steps", "Lake Steps"], ["kenshi_lake_pier", "Lake Pier"],
    ["kenshi_well_pavilion", "Well Pavilion"], ["kenshi_watchtower", "Watchtower"], ["kenshi_wall_fence", "Wall Fence (8 m)"], ["kenshi_gate_rocks", "Gate Rocks"]
  ]],
  ["yamabushi", "Yamabushi", [
    ["yam_great_spiral", "Great Spiral"], ["yam_pillar", "Rock Pillar"], ["yam_fire_bowl", "Blue Fire Bowl"], ["yam_prayer_stone", "Prayer Stone"], ["yam_great_dojo", "Mountain Dojo"], ["yam_library", "Library (2 floors)"], ["yam_house", "House (tile)"], ["yam_house_thatch", "Tea House (thatch)"], ["yam_gate", "Gatehouse"], ["yam_banner_pole", "Green Banner"],
    ["yam_bridge", "Cliff Bridge"], ["yam_burrow_arch", "Burrow Arch"], ["yam_spirit_lantern", "Spirit Lantern"], ["yam_shrine", "Lookout Shrine"], ["yam_bench", "Bench"], ["yam_stone_weights", "Stone Weights"]
  ]],
  ["sohei", "Sohei", [
    ["sohei_pagoda", "Pagoda"], ["sohei_back_steps", "Pagoda Steps"], ["sohei_orange_gate", "Orange Gate"], ["sohei_path_slab", "Path Slab"], ["sohei_hill_shrine", "Hill Shrine"], ["sohei_incense_bowl", "Incense Bowl"],
    ["sohei_maple", "Maple Bed"], ["sohei_flag_pole", "Flag Pole"], ["sohei_great_dojo", "Temple Dojo"], ["sohei_library", "Library (2 floors)"], ["sohei_hall", "Hall"], ["sohei_house", "House"],
    ["sohei_shop", "Shop"], ["sohei_gate", "Gatehouse"], ["sohei_banner_pole", "Gold Banner"], ["sohei_wall", "Temple Wall (8 m)"], ["sohei_bell_tower", "Bell Tower"]
  ]],
  ["wokou", "Wokou", [
    ["wok_lighthouse", "Lighthouse"], ["wok_dragon_ship", "Dragon Ship (30 m)"], ["wok_ship_plank", "Boarding Plank"], ["wok_night_stall_fish", "Night Stall: Fish"], ["wok_night_stall_treasure", "Night Stall: Treasure"], ["wok_night_stall_lanterns", "Night Stall: Lanterns"], ["wok_big_crane", "Swinging Crane"], ["wok_net_rack", "Drying Nets"], ["wok_great_dojo", "Wokou Dojo"], ["wok_hall", "Hall"], ["wok_trade_house", "Trading House"], ["wok_house", "House (tile)"], ["wok_house_thatch", "House (thatch)"], ["wok_watchtower", "Watchtower"],
    ["wok_banner_pole", "Navy Banner"], ["wok_pier", "Pier"], ["wok_boat", "Ship"], ["wok_boathouse", "Boat Shed"], ["wok_crane", "Harbour Crane"], ["wok_cargo", "Cargo"],
    ["wok_fence", "Low Fence"], ["wok_gangplank", "Gangplank"], ["wok_hatch", "Ship Hatch"], ["wok_shed_wall", "Shed Wall + Door"]
  ]],
  ["warrior", "Warrior", [
    ["war_giant_shield", "Giant Shield"], ["war_plank_bridge", "Ditch Bridge"], ["war_siege_wreck", "Broken Siege Tower"], ["war_burnt_tree", "Burnt Tree"], ["war_field_debris", "Battle Debris"], ["war_torn_pole", "Torn Banner Pole"],
    ["war_fire_basket", "Fire Basket"], ["war_great_dojo", "Great Dojo"], ["war_hall", "Hall (gold banners)"], ["war_house_large", "House (2 floors)"], ["war_forge", "Forge"], ["war_storehouse", "Storehouse"],
    ["war_house", "House (tile)"], ["war_house_thatch", "House (thatch)"], ["war_well", "Covered Well"], ["war_gate", "Gate Tower"], ["war_watchtower", "Watchtower"], ["war_palisade", "Palisade (8 m)"],
    ["war_palisade_banner", "Palisade + Banner"], ["war_torch", "Torch Post"], ["war_spear_rack", "Spear Rack"], ["war_sawhorse", "Training Horse"], ["war_target", "Straw Target"], ["war_fence", "Yard Fence (4 m)"],
    ["war_banner_pole", "Banner Pole"], ["war_garden", "Vegetable Garden"], ["war_tree", "Shade Tree"], ["war_bush", "Bush"], ["war_cellar_door", "Cellar Door"], ["war_armory_door", "Armory Door"]
  ]],
  ["sherwood", "Sherwood", [
    ["sher_oak", "Great Oak"], ["sher_oak_mid", "Oak (smaller)"], ["sher_stairs", "Oak Stairs"], ["sher_house_a", "Tree House A"], ["sher_house_b", "Tree House B"], ["sher_house_c", "Tree House C"],
    ["sher_ring_2", "Round Deck A"], ["sher_ring_3", "Round Deck B"], ["sher_lookout", "Lookout Stump"], ["sher_nest", "Crow's Nest"], ["sher_rope_bridge", "Rope Bridge"], ["sher_span_1", "Rope Bridge 2"],
    ["sher_span_2", "Rope Bridge 3"], ["sher_span_3", "Rope Bridge 4"], ["sher_span_4", "Rope Bridge 5"], ["sher_ladder", "Ladder"], ["sher_shroom", "Jump Mushroom"], ["sher_snag", "Broken Trunk"],
    ["sher_bough", "Big Branch"], ["sher_feast_deck", "Feast Deck"], ["sher_feast_tent", "Feast Tent"], ["sher_feast_table", "Feast Table"], ["sher_hut_acorn", "Acorn Hut"], ["sher_hut_loft", "Loft Hut"],
    ["sher_oak_door", "Glowing Oak Door"], ["sher_vault", "Vault (shut)"], ["sher_vault_open", "Vault (open)"], ["sher_leaf_tent", "Leaf Tent"], ["sher_campfire", "Campfire"], ["sher_log", "Sitting Log"],
    ["sher_river_log", "River Log"], ["sher_book_stump", "Book Stump"], ["sher_red_book", "Red Book"], ["sher_owl", "Owl"], ["sher_owl_stump", "Owl's Trunk"], ["sher_toadstools", "Toadstools"],
    ["sher_glowcaps", "Glowing Mushrooms"], ["sher_fern", "Ferns"], ["sher_blooms", "Wildflowers"], ["sher_post_lamp", "Post Lamp"], ["sher_acorn_dark", "Acorn Lamp (dark)"], ["sher_acorn_lit", "Acorn Lamp (lit)"],
    ["sher_pennon", "Green Pennant"], ["sher_rune_stone", "Rune Stone"], ["sher_stores", "Barrels and Stores"], ["sher_keep", "Castle Keep"], ["sher_gatehouse", "Castle Gatehouse"], ["sher_castle_wall", "Castle Wall"],
    ["sher_castle_tower", "Castle Tower"], ["sher_castle_steps", "Castle Steps"], ["sher_castle_rail", "Castle Railing"], ["sher_stable", "Castle Stable"], ["sher_hay_bales", "Hay Bales"], ["sher_straw_man", "Straw Man"],
    ["sher_toll_bridge", "Toll Bridge"], ["sher_toll_booth", "Toll Booth"], ["sher_mill", "Mill"], ["sher_mill_wheel", "Mill Wheel"], ["sher_paddle", "Mill Paddle"], ["sher_cottage", "Cottage"],
    ["sher_cottage_long", "Cottage (long)"], ["sher_well", "Well"], ["sher_washing", "Washing Line"], ["sher_paddock", "Paddock"], ["sher_captain", "Captain (figure)"], ["sher_tavernkeep", "Tavern Keeper (figure)"],
    ["sher_keeper", "Keeper (figure)"], ["sher_miller", "Miller (figure)"], ["sher_sheriff", "Sheriff (figure)"], ["sher_guard", "Guard + Spear (figure)"], ["sher_guard_staff", "Guard (figure)"]
  ]],
  ["chumpz", "Chumpz", [
    ["chz_bar", "Banana Bar"], ["chz_bait_shop", "Bait & Book Shop"], ["chz_dice_hall", "Dice Hall"], ["chz_shack", "Shack (teal)"], ["chz_shack_red", "Shack (red)"], ["chz_hut", "Thatched Hut"],
    ["chz_smokehouse", "Smokehouse"], ["chz_fish_rack", "Fish Rack"], ["chz_banana_well", "Banana Well"], ["chz_dock", "Boardwalk (8 m)"], ["chz_pier", "Pier (10 m)"], ["chz_rowboat", "Rowboat"],
    ["chz_rowboat_sunk", "Sunken Rowboat"], ["chz_sailboat", "Sailboat"], ["chz_barrels", "Barrels"], ["chz_crates", "Crates + Bananas"], ["chz_bottles", "Bottles"], ["chz_table", "Table + Stools"],
    ["chz_lantern_post", "Lantern Post"], ["chz_lounge_door", "Lounge Door"], ["chz_casino_door", "Casino Door"], ["chz_store_door", "Back Store Door"], ["chz_cabin_hatch", "Cabin Hatch"], ["chz_net_line", "Net Line"],
    ["chz_lilypads", "Lily Pads"], ["chz_palm", "Palm"], ["chz_banana", "Banana Plant"], ["chz_ape_racer", "Ape: Racer"], ["chz_ape_band", "Ape: Banana Band"], ["chz_ape_chain", "Ape: Big Chain"],
    ["chz_ape_peel", "Ape: Peely"], ["chz_ape_peng", "Ape: Pengu"]
  ]],
  ["saints-la", "Saints of LA", [
    ["sl_ferris_wheel", "Ferris Wheel (turns)"], ["sl_ferris_base", "Ferris Wheel Legs"], ["sl_fairground", "Fairground (50 x 44 m)"], ["sl_truck_tacos", "Taco Truck"], ["sl_truck_burgers", "Burger Truck"], ["sl_truck_cream", "Ice Cream Truck"], ["sl_mural_sunset", "Mural: Sunset"], ["sl_mural_wings", "Mural: Wings"], ["sl_mural_cruise", "Mural: Cruise"], ["sl_mural_block", "Mural: Love Your Block"], ["sl_neon_lowriders", "Neon: Lowriders"], ["sl_neon_cosmic", "Neon: Cosmic Bowl"], ["sl_neon_saints", "Neon: Saints"], ["sl_neon_late", "Neon: Open Late"], ["sl_neon_halo", "Neon: Halo and Wings"], ["sl_neon_sunset", "Neon: Sunset"], ["sl_neon_blade", "Neon: Starlite Blade"], ["sl_hq", "Saints HQ"], ["sl_arena", "Arena"], ["sl_library", "Library"], ["sl_game_hall", "Game Hall"], ["sl_garage", "Auto Shop"], ["sl_apartments", "Apartments"],
    ["sl_market", "Market Tent"], ["sl_court", "Basketball Court"], ["sl_car_sport", "Sports Car Blue"], ["sl_car_blue", "Lowrider Blue"], ["sl_car_gold", "Lowrider Gold"], ["sl_car_purple", "Lowrider Purple"], ["sl_car_red", "Car Red"],
    ["sl_car_black", "Car Black"], ["sl_car_white", "Car White"], ["sl_palm_tall", "Tall Palm"], ["sl_streetlight", "Street Light"], ["sl_util_pole", "Utility Pole"], ["sl_planter", "Planter"],
    ["sl_bench", "Bench"], ["sl_lot_a", "City Lot A"], ["sl_lot_b", "City Lot B"], ["sl_lot_c", "City Lot C"], ["sl_lot_d", "City Lot D"], ["sl_tower_a", "Tower A"],
    ["sl_tower_b", "Tower B"], ["sl_tower_c", "Tower C"], ["sl_hills_sign", "Hills Sign"], ["sl_shop_door", "Custom Shop Door"]
  ]],
  ["cute-creepy", "Cute & Creepy", [
    ["cc_manor", "Gothic Manor"], ["cc_library", "Library"], ["cc_game_hall", "Game Hall"], ["cc_witch_hut", "Witch Cottage"], ["cc_cottage", "Cottage"], ["cc_cottage_b", "Cottage (tall)"],
    ["cc_crypt", "Crypt"], ["cc_graves", "Graves"], ["cc_grave_nameless", "Nameless Grave"], ["cc_skeleton", "Skeleton"], ["cc_great_tree", "Great Dead Tree"], ["cc_dead_tree", "Dead Tree"],
    ["cc_gate", "Iron Gate"], ["cc_fence", "Iron Fence (4 m)"], ["cc_lamp", "Street Lamp"], ["cc_pumpkin", "Jack-o-Lantern"], ["cc_pumpkins", "Pumpkin Pile"], ["cc_cauldron", "Cauldron"],
    ["cc_well", "Well"], ["cc_scarecrow", "Scarecrow Target"], ["cc_ghost", "Ghost"], ["cc_candles", "Candles"], ["cc_bench", "Bench"], ["cc_feast_table", "Feast Table"],
    ["cc_moon_ledge", "Moon Ledge"], ["cc_banner_pole", "Spider Banner"], ["cc_hall_door", "Game Hall Door"], ["cc_flower_moon", "Kokeshi Flower Moon"], ["cc_mamoru", "Mamoru"], ["cc_nariko", "Nariko"],
    ["cc_ostara", "Ostara"], ["cc_mochi", "Mochi"], ["cc_lunar_witch", "Ghostwing"], ["cc_witch_ophira", "Ophira"], ["cc_witch_elyndra", "Elyndra"], ["cc_witch_lunara", "Lunara"],
    ["cc_witch_seer", "Ophira the Seer"], ["cc_ancient_tree", "Ancient Tree"], ["cc_sacred_circle", "Sacred Circle"], ["cc_petal_carpet", "Fallen Petals"], ["cc_owl_avelor", "Owl of Summoning"], ["cc_sacred_circle_lit", "Sacred Circle (lit)"],
    ["cc_owl_constellation", "Owl Constellation"], ["cc_wild_roots", "Waking Roots"], ["cc_jack_dark", "Pumpkin (dark)"], ["cc_jack_lit", "Pumpkin (lit)"], ["cc_moon_cakes", "Moon Cakes"], ["cc_trickster", "Trickster"],
    ["cc_chime_light", "Chime Light"], ["cc_shadow", "Shadow"]
  ]],
  ["nature", "Trees, rocks and signs", [
    ["cherry_blossom", "Cherry Tree"], ["bamboo", "Bamboo"], ["pine_1", "Pine"], ["tree_1", "Cloud Pine"], ["rock_1", "Boulder"], ["wooden_sign", "Sign Post"],
    ["small_bridge", "Small Bridge"]
  ]],
  ["stalls", "Market stalls", [
    ["sam_goods_plums", "Plum Goods"], ["sam_goods_rice", "Rice Goods"], ["town_ronin_tea", "Ronin Tea"], ["town_ronin_herbs", "Ronin Herbs"], ["town_shogun_silk", "Shogun Silk"], ["town_shogun_sweets", "Shogun Sweets"],
    ["town_bushi_maps", "Bushi Maps"], ["town_bushi_stew", "Bushi Stew"], ["town_ashigaru_rice", "Ashigaru Rice"], ["town_ashigaru_greens", "Ashigaru Greens"], ["town_kenshi_tea", "Kenshi Tea"], ["town_kenshi_scrolls", "Kenshi Scrolls"],
    ["town_sohei_incense", "Sohei Incense"], ["town_sohei_dumplings", "Sohei Dumplings"], ["town_warrior_shields", "Warrior Shields"], ["town_warrior_stew", "Warrior Stew"], ["town_buke_tools", "Buke Tools"], ["town_buke_bread", "Buke Bread"],
    ["town_yamabushi_rope", "Yamabushi Rope"], ["town_yamabushi_wool", "Yamabushi Wool"], ["town_wokou_fish", "Wokou Fish"], ["town_wokou_pearls", "Wokou Pearls"]
  ]],
  ["lights", "Lights and chests", [
    ["lantern_1", "Path Lantern"], ["hanging_lantern", "Hanging Lantern", "🏮"], ["toro_lantern", "Fire Bowl", "🔥"], ["ambient_glow", "Ambient Glow", "✨"], ["treasure_chest", "Treasure Chest", "💰"]
  ]],
  ["stairs", "Stairs", [
    ["kit_stairs_stone", "Stone Stairs (4 m)"], ["kit_stairs_wood", "Wooden Stairs (4 m)"], ["kit_stairs_cliff", "Cliff Stairs (12 m)"], ["kit_stairs_fire", "Fire Escape (12 m)"]
  ]],
];

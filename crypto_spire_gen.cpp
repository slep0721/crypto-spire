#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

// ============================================================================
// Crypto Spire - Slay the Spire 風格密碼學卡牌網頁遊戲產生器 (C++17)
// 功能特色：
//   - 三大角色：DES (16層)、3DES (64 Rounds / 16層)、AES (10/12/14層)
//   - 拖曳出牌 + 曲線指向箭頭 + 抽牌/攻防動畫 + 回合切換橫幅動畫
//   - 獨立分開的敵人意圖（攻擊 / 防禦 / 強化 / 負面效果）
//   - 原版「好好搜刮！」捲軸獎勵 UI 與寶箱系統
//   - 隱藏遇敵規則（前 3 戰弱怪、第 4 戰起強怪；雙精英 A/B 不重複）
//   - 設定選單 + 真實 SL (Save-Load) 樓層快照存讀檔機制
// ============================================================================

struct Card {
    std::string id;
    std::string name;
    std::string hero;      // "DES", "3DES", "AES", "NEUTRAL", "STATUS"
    std::string type;      // "attack", "skill", "power", "status"
    std::string rarity;    // "starter", "common", "uncommon", "rare", "status"
    std::string art;
    int cost;
    int damage;
    int hits;
    int block;
    int draw;
    int energyGain;
    int vuln;
    int weak;
    bool aoe;
    bool exhaust;
    std::string special;
    std::string desc;
    bool ethereal = false;
    bool eternal = false;
    bool innate = false;
    bool retain = false;
    int poison = 0;
};

struct Hero {
    std::string id;
    std::string name;
    std::string title;
    std::string color;
    std::string accent;
    std::string bgGrad;
    int maxHp;
    int gold;
    int energy;
    int totalRounds;
    int mapFloors;
    int roundsPerFloor;
    std::string descLine1;
    std::string descLine2;
    std::string relicId;
    std::vector<std::string> starterDeck;
};

struct Relic {
    std::string id;
    std::string name;
    std::string rarity;    // "starter", "common", "uncommon", "rare", "event", "shop"
    std::string icon;
    std::string desc;
    int price;
};

struct Potion {
    std::string id;
    std::string name;
    std::string rarity;    // "common", "uncommon", "rare"
    std::string target;    // "self", "enemy", "all_enemies", "passive"
    std::string shape;     // "flask", "round", "tall", "diamond", "bottle"
    std::string color1;
    std::string color2;
    bool outOfCombat;
    int price;
    std::string desc;
};

struct Enemy {
    std::string id;
    std::string name;
    std::string tier;      // "easy", "hard", "elite", "boss"
    std::string art;
    int baseHp;
    int baseAtk;
    int baseBlk;
    std::string behavior;
    int initArtifact = 0;
};

struct GameEvent {
    std::string id;
    std::string title;
    std::string story;
    std::string opt1Text;
    std::string opt1Sub;
    std::string opt1Act;
    std::string opt2Text;
    std::string opt2Sub;
    std::string opt2Act;
    std::string opt3Text;
    std::string opt3Sub;
    std::string opt3Act;
};

std::string jsonEscape(const std::string& s) {
    std::ostringstream o;
    for (unsigned char c : s) {
        switch (c) {
            case '"':  o << "\\\""; break;
            case '\\': o << "\\\\"; break;
            case '\b': o << "\\b"; break;
            case '\f': o << "\\f"; break;
            case '\n': o << "\\n"; break;
            case '\r': o << "\\r"; break;
            case '\t': o << "\\t"; break;
            default:   o << c; break;
        }
    }
    return o.str();
}

std::vector<Hero> buildHeroes() {
    return {
        {
            "DES", "DES 衛士", "16 層 · 56-bit 金鑰",
            "#c27828", "#e8c76e",
            "radial-gradient(circle at 72% 45%, #5e2418 0%, #26100d 50%, #0d0a09 100%)",
            80, 99, 3, 16, 16, 1,
            "用攻擊與技能切換兩種姿態。",
            "攻擊切到 R 態，技能切到 L 態。部分卡牌會因姿態而變強。",
            "rel_ip",
            {"des_strike","des_strike","des_strike","des_strike",
             "des_defend","des_defend","des_defend","des_defend",
             "des_ebox","des_swap"}
        },
        {
            "3DES", "3DES 堡壘", "64 Rounds (16 層) · 168-bit 金鑰",
            "#7c4d9c", "#bfa0d9",
            "radial-gradient(circle at 72% 45%, #3d214d 0%, #1c1124 50%, #0c090e 100%)",
            78, 99, 3, 64, 16, 4,
            "擅長格擋，並利用消耗牌觸發效果。",
            "每打出一張牌就前進一步。走完一圈獲得 4 點格擋，戰勝後回復 5 點生命。",
            "rel_ede",
            {"tdes_enc","tdes_enc","tdes_enc","tdes_enc",
             "tdes_dec","tdes_dec","tdes_dec","tdes_dec",
             "tdes_ede","tdes_k2"}
        },
        {
            "AES", "AES-256 矩陣師", "14 層 · 256-bit 現代標準",
            "#2c6b7c", "#82bacc",
            "radial-gradient(circle at 72% 45%, #1d424f 0%, #10232b 50%, #090d0f 100%)",
            72, 99, 3, 14, 14, 1,
            "打出標記 ①～④ 的卡牌，點亮矩陣。",
            "四個不同的步驟都亮起來就會爆發，不必照順序出牌。",
            "rel_fips",
            {"aes_sub","aes_sub","aes_sub",
             "aes_shift","aes_shift","aes_shift",
             "aes_mix","aes_mix",
             "aes_ark","aes_ark"}
        }
    };
}

std::vector<Card> buildCards() {
    return {
        // ==================== DES 衛士（4 初始 + 18 白 + 18 藍 + 10 金 = 50 張） ====================
        // 核心被動：打出攻擊牌自動切 R 態、技能牌自動切 L 態；控態牌與連動牌則具專屬型態效果
        // 初始卡牌
        {"des_strike","S-Box 打擊","DES","attack","starter","des_strike",1, 7,1,0, 0,0,0,0, false,false,"none",
         "造成 7 點傷害。"},
        {"des_defend","P-Box 防禦","DES","skill","starter","des_defend",1, 0,0,7, 0,0,0,0, false,false,"none",
         "獲得 7 點格擋。"},
        {"des_ebox","E-Box 擴張","DES","attack","starter","des_ebox",1, 6,1,0, 1,0,2,0, false,false,"none",
         "造成 6 點傷害，施加 2 層易傷，抽 1 張牌。"},
        {"des_swap","32-bit 換位","DES","skill","starter","des_swap",0, 0,0,4, 1,0,0,0, false,false,"des_swap",
         "獲得 4 點格擋，抽 1 張牌，反轉 L / R 姿態。"},
        // 白卡 Common (10 張)
        {"des_c_jab","快斬","DES","attack","common","des_c_jab",1, 7,1,0, 0,0,0,0, false,false,"des_shift_draw",
         "造成 7 點傷害。若本回合已換位，抽 1 張牌。"},
        {"des_c_wall","鐵壁","DES","skill","common","des_c_wall",1, 0,0,7, 0,0,0,0, false,false,"des_shift_guard",
         "獲得 7 點格擋。若本回合已換位，額外獲得 3 點格擋。"},
        {"des_c_sweep","橫掃","DES","attack","common","des_c_sweep",1, 6,1,0, 0,0,1,0, true,false,"none",
         "對所有敵人造成 6 點傷害並給予 1 層易傷。"},
        {"des_c_shift","急濾","DES","skill","common","des_c_shift",0, 0,0,0, 2,0,0,0, false,true,"none",
         "抽 2 張牌。消耗。"},
        {"des_c_feint","虛晃一招","DES","attack","common","des_c_feint",1, 5,1,0, 0,0,1,0, false,false,"des_swap",
         "造成 5 點傷害，給予 1 層易傷，反轉 L / R 姿態。"},
        {"des_c_pommel","劍柄重擊","DES","attack","common","des_c_pommel",1, 6,1,0, 1,0,0,0, false,false,"des_l",
         "造成 6 點傷害，抽 1 張牌。強制切至 L 態。"},
        {"des_c_brace","架勢防禦","DES","skill","common","des_c_brace",1, 0,0,7, 0,0,0,1, false,false,"none",
         "獲得 7 點格擋，給予目標 1 層虛弱。"},
        {"des_c_twin","雙連刺","DES","attack","common","des_c_twin",1, 4,2,0, 0,0,0,0, false,false,"des_marked_cut",
         "造成 4 點傷害 2 次。若目標處於易傷，每擊追加 2 點傷害。"},
        {"des_c_rush","突襲","DES","attack","common","des_c_rush",0, 4,1,0, 0,0,0,0, false,false,"des_rush",
         "造成 4 點傷害。若處於 L 態，抽 1 張牌。"},
        {"des_c_guardstep","踏步格擋","DES","skill","common","des_c_guardstep",1, 0,0,5, 0,0,0,0, false,false,"des_guardstep",
         "獲得 5 點格擋，下張攻擊傷害 +3。"},
        // 藍卡 Uncommon (10 張)
        {"des_u_pc1","淨化盾","DES","skill","uncommon","des_u_pc1",1, 0,0,8, 1,0,0,0, false,false,"des_exhaust_fault",
         "獲得 8 點格擋，消耗手牌中的狀態與詛咒牌，抽 1 張牌。"},
        {"des_u_pc2","磨刃","DES","skill","uncommon","des_u_pc2",1, 0,0,0, 1,0,0,0, false,true,"des_strength",
         "獲得 2 點力量，抽 1 張牌。"},
        {"des_u_feistel","雙影連斬","DES","attack","uncommon","des_u_feistel",2, 6,2,0, 0,0,0,0, false,false,"des_feistel",
         "造成 6 點傷害 2 次。若處於 R 態，額外獲 5 點格擋並切回 L 態。"},
        {"des_u_parity","護身結界","DES","power","uncommon","des_u_parity",1, 0,0,0, 0,0,0,0, false,false,"power_dexterity",
         "獲得 1 層敏捷。每層使卡牌的格擋 +1。"},
        {"des_u_ambush","破綻打擊","DES","attack","uncommon","des_u_ambush",1, 7,1,0, 0,0,0,0, false,false,"des_ambush",
         "造成 7 點傷害。若目標處於易傷，額外 +5 傷害並獲 1 能量。"},
        {"des_u_whirl","旋風亂斬","DES","attack","uncommon","des_u_whirl",2, 5,2,0, 0,0,0,0, true,false,"des_swap",
         "對所有敵人造成 5 點傷害 2 次，反轉 L / R 姿態。"},
        {"des_u_overload","超負荷","DES","power","uncommon","des_u_overload",1, 0,0,0, 0,0,0,0, false,false,"des_overload",
         "每對敵人施加易傷時，抽 1 張牌並獲得 4 點格擋。"},
        {"des_u_end_process","結束進程","DES","skill","uncommon","des_u_end_process",1, 0,0,0, 0,0,1,0, false,true,"des_end_process",
         "給予敵人 1 層易傷，獲得等同敵人目前易傷層數的力量。消耗。"},
        {"des_u_flip_guard","反手格擋","DES","skill","uncommon","des_u_flip_guard",1, 0,0,8, 0,0,0,0, false,false,"des_flip_guard",
         "獲得 8 點格擋。若處於 R 態，抽 1 張牌。"},
        {"des_u_bloodrush","燃血蓄能","DES","skill","uncommon","des_u_bloodrush",0, 0,0,0, 1,2,0,0, false,true,"des_bloodrush",
         "失去 3 點生命，獲得 2 點能量並抽 1 張牌。消耗。"},
        {"des_u_stance_flow","流轉架勢","DES","power","uncommon","des_u_stance_flow",1, 0,0,0, 0,0,0,0, false,false,"power_des_flow",
         "每回合第一次切換 L / R 姿態時，抽 1 張牌。"},
        {"des_u_cripple","斷筋斬","DES","attack","uncommon","des_u_cripple",2, 11,1,0, 0,0,2,2, false,true,"none",
         "造成 11 點傷害，給予 2 層易傷與 2 層虛弱。消耗。"},
        // 金卡 Rare (6 張)
        {"des_r_sbox8","八連重擊","DES","attack","rare","des_r_sbox8",1, 3,4,0, 0,0,0,2, false,false,"none",
         "造成 3 點傷害 4 次，給予 2 層虛弱。"},
        {"des_r_fp","終結連斬","DES","attack","rare","des_r_fp",2, 14,1,0, 0,0,0,0, false,false,"des_shift_finisher",
         "造成 14 點傷害，本回合每次換位追加 3 點。"},
        {"des_r_mirror","雙態過載","DES","power","rare","des_r_mirror",1, 0,0,0, 0,0,0,0, false,false,"power_des_mirror",
         "每次切換 L / R 姿態時，獲 2 格擋並對隨機敵人造成 2 傷害。"},
        {"des_r_overdrive","極速狂襲","DES","skill","rare","des_r_overdrive",1, 0,0,0, 3,1,0,0, false,true,"none",
         "抽 3 張牌，獲得 1 點能量。消耗。"},
        {"des_r_execute","處決一擊","DES","attack","rare","des_r_execute",2, 14,1,0, 0,0,0,0, false,false,"des_execute",
         "造成 14 點傷害。若目標生命低於一半，傷害加倍！"},
        {"des_r_blade_form","劍聖架勢","DES","power","rare","des_r_blade_form",2, 0,0,0, 0,0,0,0, false,false,"power_des_blade",
         "立即獲得 2 點力量。每回合開始時，獲 1 點力量並切至 L 態。"},

        // DES 衛士：擴充卡牌
        {"des_c_probe","試鋒","DES","attack","common","des_c_probe",1, 6,1,0, 0,0,1,0, false,false,"none",
         "造成 6 點傷害，給予 1 層易傷。"},
        {"des_c_backhand","逆握短斬","DES","attack","common","des_c_backhand",1, 6,1,0, 0,0,0,0, false,false,"des_left_cut",
         "造成 6 點傷害。處於 L 態時追加 4 點傷害。"},
        {"des_c_recover","出鞘整步","DES","skill","common","des_c_recover",1, 0,0,8, 0,0,0,0, false,false,"des_r",
         "獲得 8 點格擋，切至 R 態。"},
        {"des_c_offhand","副手格架","DES","skill","common","des_c_offhand",1, 0,0,6, 0,0,0,0, false,false,"des_right_wall",
         "獲得 6 點格擋。處於 R 態時額外獲得 4 點格擋。"},
        {"des_c_split","短距分流","DES","attack","common","des_c_split",1, 4,1,3, 1,0,0,0, false,false,"none",
         "造成 4 點傷害，獲得 3 點格擋，抽 1 張牌。"},
        {"des_c_hook","卸力鉤斬","DES","attack","common","des_c_hook",1, 6,1,0, 0,0,0,1, false,false,"des_l",
         "造成 6 點傷害、給予 1 層虛弱並切至 L 態。"},
        {"des_c_foresight","預讀架勢","DES","skill","common","des_c_foresight",1, 0,0,4, 2,0,0,0, false,true,"none",
         "獲得 4 點格擋，抽 2 張牌。"},
        {"des_c_sentry","起手守望","DES","skill","common","des_c_sentry",1, 0,0,6, 0,0,0,0, false,false,"none",
         "獲得 6 點格擋。", false, false, true},
        {"des_u_pivot","折身格劍","DES","skill","uncommon","des_u_pivot",1, 0,0,7, 0,0,0,0, false,false,"des_reversal",
         "獲得 7 點格擋。處於 R 態時，下張攻擊傷害 +4 並切至 L 態；否則切至 R 態。", false, false, false, true},
        {"des_u_bitstorm","位元風暴","DES","attack","uncommon","des_u_bitstorm",2, 9,1,0, 0,0,0,2, true,false,"des_swap",
         "對全體造成 9 點傷害並給予 2 層虛弱。反轉 L / R 姿態。"},
        {"des_u_overhand","架盾重斬","DES","attack","uncommon","des_u_overhand",1, 5,1,0, 0,0,0,0, false,false,"des_block_strike",
         "造成 5 點傷害，追加等同目前格擋的傷害。"},
        {"des_u_half_guard","半域護甲","DES","skill","uncommon","des_u_half_guard",2, 0,0,12, 1,0,0,0, false,false,"des_right_wall",
         "獲得 12 點格擋，抽 1 張牌。處於 R 態時額外獲得 4 點格擋。"},
        {"des_u_patrol","校驗巡防","DES","power","uncommon","des_u_patrol",1, 0,0,0, 0,0,0,0, false,false,"power_des_exhaust",
         "每回合前 2 次消耗各獲 3 格擋並抽 1 張牌。回合末改在下回合抽牌。"},
        {"des_u_crosscut","交叉刻痕","DES","attack","uncommon","des_u_crosscut",1, 5,2,0, 0,0,0,0, false,true,"des_marked_cut",
         "造成 5 點傷害 2 次。若目標處於易傷，每擊追加 2 點傷害。"},
        {"des_u_register","換位預演","DES","skill","uncommon","des_u_register",1, 0,0,3, 1,0,0,0, false,false,"des_swap",
         "獲得 3 點格擋，抽 1 張牌，反轉 L / R 姿態。", false, false, true},
        {"des_u_flaring","燃刃蓄勢","DES","skill","uncommon","des_u_flaring",0, 0,0,0, 0,0,0,0, false,true,"next_atk_6",
         "下張攻擊傷害 +6。"},
        {"des_r_opening","初輪穿刺","DES","attack","rare","des_r_opening",1, 8,1,0, 0,0,2,0, false,true,"none",
         "造成 8 點傷害，給予 2 層易傷。", false, false, true},
        {"des_r_final_flip","逆位終式","DES","attack","rare","des_r_final_flip",2, 10,1,0, 0,0,0,0, true,false,"des_reversal",
         "對全體造成 10 點傷害。處於 R 態時，下張攻擊傷害 +4 並切至 L 態；否則切至 R 態。"},
        {"des_r_parity_guard","終輪護陣","DES","power","rare","des_r_parity_guard",2, 0,0,0, 0,0,0,0, false,false,"power_des_parity",
         "每回合最多保留 16 點格擋。第二次換位時獲得 7 點格擋。"},
        {"des_r_split_chain","交錯八位","DES","attack","rare","des_r_split_chain",2, 4,3,0, 0,0,0,1, false,false,"des_link_chain",
         "造成 4 點傷害 3 次，給予 1 層虛弱並切至 L 態。本回合已換位至少兩次時，每擊追加 2 點傷害。"},

        // ==================== 3DES 堡壘（4 初始 + 18 白 + 18 藍 + 10 金 = 50 張） ====================
        // 初始卡牌
        {"tdes_enc","加密打擊 (E)","3DES","attack","starter","tdes_enc",1, 7,1,0, 0,0,0,0, false,false,"tdes_e",
         "造成 7 點傷害。虛無。", true},
        {"tdes_dec","解密防禦 (D)","3DES","skill","starter","tdes_dec",1, 0,0,5, 0,0,0,0, false,false,"tdes_d",
         "獲得 5 點格擋。"},
        {"tdes_ede","E-D-E 轉換","3DES","attack","starter","tdes_ede",1, 0,1,0, 1,0,1,1, false,false,"tdes_ede_slam",
         "給予 1 層易傷與 1 層虛弱，造成目前格擋 75% 傷害，抽 1 張牌。"},
        {"tdes_k2","雙金鑰同步","3DES","skill","starter","tdes_k2",0, 0,0,0, 1,1,0,0, false,true,"tdes_e",
         "獲得 1 點能量，抽 1 張牌。虛無。消耗。", true},
        // 白卡 Common (10 張)
        {"tdes_c_bash","重鎧壓擊","3DES","attack","common","tdes_c_bash",1, 7,1,0, 0,0,0,1, false,false,"tdes_e",
         "造成 7 點傷害，給予 1 層虛弱。"},
        {"tdes_c_guard","雙層虛壁","3DES","skill","common","tdes_c_guard",1, 0,0,8, 1,0,0,0, false,false,"tdes_d",
         "獲得 8 點格擋，抽 1 張牌。", true},
        {"tdes_c_sweep","震地猛擊","3DES","attack","common","tdes_c_sweep",1, 5,1,3, 0,0,0,0, true,false,"tdes_e",
         "獲得 3 點格擋，對所有敵人造成 5 點傷害。"},
        {"tdes_c_compat","幽影快斬","3DES","attack","common","tdes_c_compat",1, 9,1,0, 1,0,0,0, false,false,"tdes_e",
         "造成 9 點傷害，抽 1 張牌。虛無。", true},
        {"tdes_c_iron_wave","鐵盾斬","3DES","attack","common","tdes_c_iron_wave",1, 5,1,5, 0,0,0,0, false,false,"tdes_e",
         "造成 5 點傷害，獲得 5 點格擋。"},
        {"tdes_c_burn_shield","焚甲盾","3DES","skill","common","tdes_c_burn_shield",1, 0,0,8, 1,0,0,0, false,false,"tdes_burn_shield",
         "獲得 8 點格擋，選擇一張手牌並消耗，抽 1 張牌。"},
        {"tdes_c_ember_strike","餘燼打擊","3DES","attack","common","tdes_c_ember_strike",1, 8,1,0, 0,0,0,0, false,false,"tdes_ember",
         "造成 8 點傷害。若本回合已有牌被消耗，抽 1 張牌。"},
        {"tdes_c_phantom_wall","幻盾","3DES","skill","common","tdes_c_phantom_wall",0, 0,0,6, 0,0,0,0, false,false,"tdes_d",
         "獲得 6 點格擋。虛無。", true},
        {"tdes_c_taunt","威嚇怒吼","3DES","skill","common","tdes_c_taunt",1, 0,0,5, 0,0,0,1, true,false,"tdes_d",
         "獲得 5 點格擋，給予所有敵人 1 層虛弱。"},
        {"tdes_c_cycle_step","三重踏步","3DES","skill","common","tdes_c_cycle_step",0, 0,0,4, 0,0,0,0, false,false,"tdes_d_draw",
         "獲得 4 點格擋。若原處於 D 態，抽 1 張牌。"},
        // 藍卡 Uncommon (10 張)
        {"tdes_u_mitm","反擊姿態","3DES","skill","uncommon","tdes_u_mitm",1, 0,0,8, 1,0,0,0, false,false,"counter_8",
         "獲得 8 點格擋並抽 1 張牌。若目標準備攻擊，反擊 7 點。"},
        {"tdes_u_rev","淨化怒濤","3DES","skill","uncommon","tdes_u_rev",1, 0,0,7, 1,0,0,1, true,false,"tdes_d_cleanse",
         "消除手牌的所有狀態牌，獲得 7 點格擋，給予全體 1 層虛弱並抽 1 張牌。"},
        {"tdes_u_pgp","固守壁壘","3DES","power","uncommon","tdes_u_pgp",1, 0,0,0, 0,0,0,0, false,false,"power_retain",
         "回合結束時最多保留 12 點格擋至下回合。"},
        {"tdes_u_cbc","重盾衝撞","3DES","attack","uncommon","tdes_u_cbc",1, 0,1,0, 0,0,0,0, false,false,"dmg_eq_blk",
         "造成等同你目前格擋值的傷害！"},
        {"tdes_u_void_armor","虛無共鳴","3DES","power","uncommon","tdes_u_void_armor",1, 0,0,0, 0,0,0,0, false,false,"power_tdes_void",
         "每當有牌進入消耗堆，獲得 3 點格擋並對隨機敵人造成 3 點傷害。", true},
        {"tdes_u_phantom_blow","幻影重錘","3DES","attack","uncommon","tdes_u_phantom_blow",2, 17,1,0, 1,0,0,0, false,false,"tdes_e",
         "造成 17 點傷害，抽 1 張牌。虛無。", true},
        {"tdes_u_dark_draw","灰燼汲取","3DES","power","uncommon","tdes_u_dark_draw",1, 0,0,0, 0,0,0,0, false,false,"power_tdes_draw",
         "每回合前兩張牌進入消耗堆時，各抽 1 張牌。回合末觸發改為下回合抽。"},
        {"tdes_u_exploit_weakness","趁勢欺人","3DES","power","uncommon","tdes_u_exploit_weakness",1, 0,0,0, 0,0,0,0, false,false,"tdes_exploit_weakness",
         "虛弱的敵人受到的傷害增加 50%。"},
        {"tdes_u_sacrifice","獻祭鍛甲","3DES","skill","uncommon","tdes_u_sacrifice",1, 0,0,9, 1,0,0,0, false,false,"tdes_burn_shield",
         "獲得 9 點格擋，選擇一張手牌並消耗，抽 1 張牌。"},
        {"tdes_u_ghost_flame","冥火震盪","3DES","attack","uncommon","tdes_u_ghost_flame",1, 10,1,0, 0,0,0,1, true,false,"tdes_e",
         "對所有敵人造成 10 點傷害並給予 1 層虛弱。虛無。", true},
        {"tdes_u_fortify","護甲倍增","3DES","skill","uncommon","tdes_u_fortify",1, 0,0,0, 1,0,0,0, false,true,"tdes_fortify",
         "使目前格擋值增加 50%（至少 +6 格擋），抽 1 張牌。消耗。"},
        // 金卡 Rare (6 張)
        {"tdes_r_3key","鋼鐵要塞","3DES","skill","rare","tdes_r_3key",2, 0,0,18, 1,0,0,0, false,false,"tdes_fortress_art",
         "獲得 18 點格擋與 1 層人工製品，抽 1 張牌。虛無。", true},
        {"tdes_r_triple","三重連斬","3DES","attack","rare","tdes_r_triple",1, 6,3,0, 0,0,2,0, false,false,"tdes_e",
         "造成 6 點傷害 3 次，給予 2 層易傷。"},
        {"tdes_r_eternal","不滅核心","3DES","power","rare","tdes_r_eternal",1, 0,0,0, 0,0,0,0, false,false,"power_tdes_eternal",
         "每打出 1 張牌，獲得 1 點格擋。"},
        {"tdes_r_ash_burst","灰燼審判","3DES","attack","rare","tdes_r_ash_burst",1, 6,1,0, 0,0,0,0, false,false,"scale_exhaust",
         "造成 6 點傷害，消耗堆每張牌追加 3 點傷害。"},
        {"tdes_r_soul_pyre","焚魂烈焰","3DES","attack","rare","tdes_r_soul_pyre",2, 6,0,0, 0,0,0,0, false,true,"tdes_soul_pyre",
         "消耗手牌中所有其他牌，每消耗 1 張對目標造成 6 點傷害並獲得 4 點格擋，下回合多抽 2 張牌。"},
        {"tdes_r_void_bastion","虛界聖殿","3DES","skill","rare","tdes_r_void_bastion",2, 0,0,15, 2,0,0,0, false,true,"tdes_void_bastion",
         "獲得 15 點格擋，回復 4 點生命，抽 2 張牌。", true},

        // 3DES 堡壘：擴充卡牌
        {"tdes_c_otp_key","一次性加密金鑰","3DES","skill","common","tdes_c_otp_key",1, 0,0,0, 0,0,2,0, false,false,"none",
         "給予敵人 2 層易傷。"},
        {"tdes_c_cleave","橫掃","3DES","attack","common","tdes_c_cleave",1, 7,1,0, 0,0,1,0, true,false,"beta_blood",
         "對所有敵人造成 7 點傷害並給予 1 層易傷。失去 1 點生命值。"},
        {"tdes_c_sequence","序列登場!","3DES","attack","common","tdes_c_sequence",0, 3,1,0, 1,0,0,1, false,false,"none",
         "造成 3 點傷害，給予 1 層虛弱並抽 1 張牌。"},
        {"tdes_c_firewall","防火牆","3DES","skill","common","tdes_c_firewall",1, 0,0,8, 0,0,0,1, false,false,"tdes_firewall",
         "選擇 1 張手牌消耗。獲得 8 點格擋並給予敵人 1 層虛弱。"},
        {"tdes_c_lockplate","鉚接護板","3DES","skill","common","tdes_c_lockplate",1, 0,0,6, 0,0,0,0, false,false,"tdes_cycle_guard",
         "獲得 6 點格擋。若這張牌會完成循環，額外獲得 4 點格擋。"},
        {"tdes_c_keyring","密鑰扣環","3DES","skill","common","tdes_c_keyring",0, 0,0,3, 0,0,0,0, false,true,"tdes_d",
         "獲得 3 點格擋。"},
        {"tdes_c_returning","回鑄輕斬","3DES","attack","common","tdes_c_returning",1, 7,1,0, 0,0,0,0, false,false,"tdes_ember_next",
         "造成 7 點傷害。若本回合已有牌被消耗，下回合多抽 1 張牌。"},
        {"tdes_c_layer_cut","分層開鑿","3DES","attack","common","tdes_c_layer_cut",1, 6,1,0, 0,0,1,0, false,false,"tdes_e",
         "造成 6 點傷害，給予 1 層易傷。"},
        {"tdes_c_baffle","初鍵擋板","3DES","skill","common","tdes_c_baffle",1, 0,0,6, 0,0,0,0, false,false,"tdes_d",
         "獲得 6 點格擋。", false, false, true},
        {"tdes_c_ash_cover","覆灰裝甲","3DES","skill","common","tdes_c_ash_cover",1, 0,0,6, 0,0,0,0, false,false,"tdes_graveguard",
         "獲得 6 點格擋。消耗堆每張牌額外提供 1 點格擋。"},
        {"tdes_c_furnace","熔鎧橫劈","3DES","attack","common","tdes_c_furnace",1, 8,1,0, 0,0,0,0, true,false,"tdes_e",
         "對全體造成 8 點傷害。", true},
        {"tdes_c_fault_sort","故障篩檢","3DES","skill","common","tdes_c_fault_sort",1, 0,0,4, 1,0,0,0, false,false,"tdes_purge_fault",
         "獲得 4 點格擋，消耗手牌中第一張詛咒或狀態牌，抽 1 張牌。"},
        {"tdes_u_key_refund","中鍵分流","3DES","skill","uncommon","tdes_u_key_refund",1, 0,0,6, 0,0,0,0, false,true,"tdes_d_rebate",
         "獲得 6 點格擋。原處於 D 態時獲 1 點能量。"},
        {"tdes_u_emergency","緊急隔離","3DES","skill","uncommon","tdes_u_emergency",1, 0,0,8, 1,0,0,0, false,true,"tdes_purge_fault",
         "獲得 8 點格擋，消耗手牌中第一張詛咒或狀態牌，抽 1 張牌。"},
        {"tdes_u_chain_guard","鍊扣閉環","3DES","skill","uncommon","tdes_u_chain_guard",2, 0,0,11, 1,0,0,0, false,false,"tdes_cycle_guard",
         "獲得 11 點格擋，抽 1 張牌。若這張牌會完成循環，額外獲得 4 點格擋。", false, false, false, true},
        {"tdes_u_forge_debris","鍛爐飛屑","3DES","attack","uncommon","tdes_u_forge_debris",2, 11,1,0, 0,0,1,0, true,false,"tdes_e",
         "對全體造成 11 點傷害並給予 1 層易傷。"},
        {"tdes_u_crucible","迴火鐵砧","3DES","attack","uncommon","tdes_u_crucible",2, 11,1,0, 0,0,0,0, false,false,"tdes_ash_cut",
         "造成 11 點傷害。本回合每消耗 1 張牌追加 2 點傷害。"},
        {"tdes_u_burnout","餘熱防層","3DES","skill","uncommon","tdes_u_burnout",1, 0,0,7, 0,0,0,1, false,false,"tdes_fresh_guard",
         "獲得 7 點格擋，給予目標 1 層虛弱。本回合每消耗 1 張牌多獲得 2 點格擋。"},
        {"tdes_u_press_opening","趁虛而入","3DES","skill","uncommon","tdes_u_press_opening",1, 0,0,0, 0,0,1,1, false,true,"tdes_press_opening",
         "給予敵人 1 層易傷與 1 層虛弱。獲得等同敵人目前虛弱層數的力量。消耗。"},
        {"tdes_u_counterseal","反擊封釘","3DES","skill","uncommon","tdes_u_counterseal",1, 0,0,7, 0,0,0,0, false,false,"counter_8",
         "獲得 7 點格擋。若目標準備攻擊，反擊 7 點。", false, false, true},
        {"tdes_u_heat_sink","散熱鑄片","3DES","skill","uncommon","tdes_u_heat_sink",1, 0,0,4, 1,0,0,0, false,false,"next_turn_draw",
         "獲得 4 點格擋，抽 1 張牌。下回合多抽 1 張牌。", true},
        {"tdes_r_gatekeeper","三重鑄門","3DES","power","rare","tdes_r_gatekeeper",2, 0,0,0, 0,0,0,0, false,false,"power_tdes_gate",
         "每回合開始時，若處於 D 態，獲得 5 點格擋並額外抽 1 張牌。"},
        {"tdes_r_corrupt_strike","腐化一擊","3DES","attack","rare","tdes_r_corrupt_strike",2, 6,0,0, 0,0,0,0, false,true,"tdes_corrupt_strike",
         "消耗手牌、棄牌堆和抽牌堆中所有詛咒與狀態牌。每消耗 1 張，對敵人造成 6 點傷害。消耗。"},
        {"tdes_r_blackslag","黑渣連鎚","3DES","attack","rare","tdes_r_blackslag",1, 4,2,0, 0,0,0,0, false,false,"tdes_ash_follow",
         "造成 4 點傷害 2 次。若本回合已有牌被消耗，每擊追加 2 點傷害。"},
        {"tdes_r_restart","備鍵重啟","3DES","skill","rare","tdes_r_restart",1, 0,0,0, 1,0,0,0, false,true,"tdes_d_rebate",
         "抽 1 張牌。原處於 D 態時獲 1 點能量。", false, false, true},
        {"tdes_r_cindershell","灰燼鎧心","3DES","skill","rare","tdes_r_cindershell",2, 0,0,13, 0,0,0,0, false,true,"tdes_fortress_art",
         "獲得 13 點格擋和 1 層人工製品。"},

        {"tdes_u_focus","戰鬥專注","3DES","skill","uncommon","tdes_u_focus",0, 0,0,0, 3,0,0,0, false,false,"beta_focus",
         "抽 3 張牌。本回合你不可再抽牌。"},
        {"tdes_u_contract","協議契約","3DES","skill","uncommon","tdes_u_contract",1, 0,0,0, 2,0,0,0, false,false,"tdes_burn_shield",
         "選擇一張手牌並消耗，抽 2 張牌。"},
        {"tdes_u_omniscience","通曉萬物","3DES","power","uncommon","tdes_u_omniscience",1, 0,0,0, 0,0,0,0, false,false,"beta_exhaust_draw",
         "每當你消耗 1 張牌，抽 1 張牌。"},
        {"tdes_u_no_pain","無懼疼痛","3DES","power","uncommon","tdes_u_no_pain",1, 0,0,0, 0,0,0,0, false,false,"beta_exhaust_block",
         "每當你消耗 1 張牌，獲得 3 點格擋。"},
        {"tdes_u_body_slam","全身衝撞","3DES","attack","common","tdes_u_body_slam",1, 0,1,0, 0,0,0,0, false,false,"dmg_eq_blk",
         "造成等同你目前格擋值的傷害。"},
        {"tdes_u_tamper","竄改竄改竄改","3DES","skill","uncommon","tdes_u_tamper",1, 0,0,0, 0,0,0,0, false,false,"beta_tamper",
         "消耗手牌中所有非攻擊牌。每消耗 1 張牌，獲得 4 點格擋。"},
        {"tdes_u_steady","穩態加密","3DES","skill","uncommon","tdes_u_steady",1, 0,0,14, 0,0,0,0, false,false,"beta_steady",
         "獲得 14 點格擋。將兩張「WEP 雜訊」加入手牌。"},
        {"tdes_u_blood","以血祭之","3DES","skill","common","tdes_u_blood",0, 0,0,0, 0,2,0,0, false,false,"beta_blood",
         "失去 3 點生命值，獲得 2 點能量。"},
        {"tdes_r_rebirth","重生","3DES","skill","rare","tdes_r_rebirth",1, 0,0,0, 1,0,0,0, false,true,"beta_rebirth",
         "選擇至多 2 張消耗牌堆的牌加入手牌，並抽 1 張牌。消耗。虛無。", true},
        {"tdes_r_leaker","洩密者","3DES","skill","rare","tdes_r_leaker",0, 0,0,0, 3,1,0,0, false,true,"beta_blood",
         "失去 6 點生命值，抽 3 張牌並獲得 1 點能量。消耗。"},
        {"tdes_r_barricade","壁壘","3DES","power","rare","tdes_r_barricade",3, 0,0,0, 0,0,0,0, false,false,"beta_barricade",
         "你的格擋不再隨回合切換而消失。"},
        {"tdes_r_block_power","「擋」的力量","3DES","power","rare","tdes_r_block_power",1, 0,0,0, 0,0,0,0, false,false,"beta_block_power",
         "每次獲得格擋時，對隨機敵人造成 6 點傷害。"},

        // ==================== AES 矩陣師（4 初始 + 18 白 + 18 藍 + 10 金 = 50 張） ====================
        // 初始卡牌（保持不變）
        {"aes_sub","替換","AES","attack","starter","aes_sub",1, 5,1,0, 0,0,0,0, false,false,"aes_1",
         "造成 5 點傷害。點亮第 ① 格。"},
        {"aes_shift","移位防護","AES","skill","starter","aes_shift",1, 0,0,5, 0,0,0,1, true,false,"aes_2",
         "獲得 5 點格擋，給予全體 1 層虛弱。點亮第 ② 格。"},
        {"aes_mix","混合衝擊","AES","attack","starter","aes_mix",1, 4,1,0, 0,0,1,0, true,false,"aes_3",
         "對所有敵人造成 4 點傷害與 1 層易傷。點亮第 ③ 格。"},
        {"aes_ark","金鑰打擊","AES","attack","starter","aes_ark",1, 5,1,4, 0,0,0,0, false,false,"aes_4",
         "造成 5 點傷害，獲得 4 點格擋。點亮第 ④ 格。"},
        // 白卡 Common (10 張)
        {"aes_c_byte","光刃替換","AES","attack","common","aes_c_byte",1, 7,1,0, 0,0,0,0, false,false,"aes_1",
         "造成 7 點傷害。點亮 ① SubBytes。"},
        {"aes_c_row","星陣位移","AES","skill","common","aes_c_row",1, 0,0,6, 1,0,0,0, false,false,"aes_2",
         "獲得 6 點格擋，抽 1 張牌。點亮 ② ShiftRows。"},
        {"aes_c_col","秘能衝擊","AES","attack","common","aes_c_col",1, 6,1,0, 0,0,1,0, true,false,"aes_3",
         "對所有敵人造成 6 點傷害與 1 層易傷。點亮 ③。"},
        {"aes_c_key","符文注能","AES","attack","common","aes_c_key",1, 6,1,4, 0,0,0,0, false,false,"aes_4",
         "造成 6 點傷害，獲得 4 點格擋。點亮 ④。"},
        {"aes_c_spark","微光電弧","AES","attack","common","aes_c_spark",0, 4,1,0, 0,0,0,0, false,false,"aes_1",
         "造成 4 點傷害。點亮 ① SubBytes。"},
        {"aes_c_prism","稜鏡護盾","AES","skill","common","aes_c_prism",1, 0,0,7, 0,0,0,0, false,false,"aes_2",
         "獲得 7 點格擋。點亮 ② ShiftRows。"},
        {"aes_c_pulse","矩陣脈衝","AES","attack","common","aes_c_pulse",1, 4,1,0, 1,0,0,0, false,false,"aes_3",
         "造成 4 點傷害，施加 2 層侵蝕並抽 1 張牌。點亮 ③ MixColumns。", false, false, false, false, 2},
        {"aes_c_lock","金鑰鎖定","AES","skill","common","aes_c_lock",1, 0,0,5, 0,0,2,0, false,false,"aes_4",
         "獲得 5 點格擋，給予目標 2 層易傷。點亮 ④。"},
        {"aes_c_scan","全盤掃描","AES","skill","common","aes_c_scan",0, 0,0,0, 1,0,0,0, false,false,"aes_scan",
         "抽 1 張牌，目前每點亮 1 步獲得 2 點格擋。"},
        {"aes_c_lance","光束穿刺","AES","attack","common","aes_c_lance",1, 4,2,0, 0,0,0,0, false,false,"aes_1",
         "造成 4 點傷害 2 次。點亮 ① SubBytes。"},
        // 藍卡 Uncommon (10 張)
        {"aes_u_gf","秘法擴散","AES","attack","uncommon","aes_u_gf",1, 6,1,0, 0,0,0,0, false,false,"aes_3",
         "造成 6 點傷害，施加 5 層侵蝕。點亮 ③ MixColumns。", false, false, false, false, 5},
        {"aes_u_xor","靈光爆發","AES","attack","uncommon","aes_u_xor",0, 3,1,0, 0,0,0,0, false,false,"aes_4_scale",
         "點亮 ④。造成 3 傷害，目前每點亮 1 步額外 +3 傷害。"},
        {"aes_u_fast","疾速律動","AES","skill","uncommon","aes_u_fast",1, 0,0,5, 2,0,0,0, false,false,"none",
         "獲得 5 點格擋，抽 2 張牌。"},
        {"aes_u_128","矩陣洪流","AES","attack","uncommon","aes_u_128",2, 11,1,0, 0,0,0,0, false,false,"aes_12",
         "造成 11 點傷害，同時點亮 ① 與 ②！"},
        {"aes_u_dual_34","星環共振","AES","skill","uncommon","aes_u_dual_34",2, 0,0,11, 0,0,0,0, false,false,"aes_34",
         "獲得 11 點格擋，同時點亮 ③ 與 ④！"},
        {"aes_u_cascade","連鎖充能","AES","skill","uncommon","aes_u_cascade",1, 0,0,0, 1,0,0,0, false,false,"aes_cascade",
         "點亮下 1 個未點亮的矩陣步驟，抽 1 張牌。"},
        {"aes_u_matrix_wall","四方晶壁","AES","skill","uncommon","aes_u_matrix_wall",1, 0,0,4, 0,0,0,0, false,false,"aes_matrix_wall",
         "獲得 4 點格擋，目前每點亮 1 步額外 +3 格擋。"},
        {"aes_u_overload","超載光線","AES","attack","uncommon","aes_u_overload",1, 7,1,0, 0,0,0,1, true,true,"aes_23",
         "對全體造成 7 傷害與 1 虛弱，同時點亮 ② 與 ③。消耗。"},
        {"aes_u_mana_flux","魔力回流","AES","power","uncommon","aes_u_mana_flux",1, 0,0,0, 0,0,0,0, false,false,"power_aes_mana",
         "每次觸發 AES 爆發時，額外獲得 1 點能量。"},
        {"aes_u_nova","雙重脈動","AES","attack","uncommon","aes_u_nova",1, 6,1,0, 0,0,0,0, false,false,"aes_nova",
         "造成 6 點傷害。若目前已點亮至少 2 步或本回合已觸發 AES 爆發，抽 2 張牌。"},
        // 金卡 Rare (6 張)
        {"aes_r_expand","爆裂擴展","AES","power","rare","aes_r_expand",1, 0,0,0, 0,0,0,0, false,false,"power_aes",
         "每次觸發 AES 爆發時，額外造成 +5 全體傷害。"},
        {"aes_r_256","絕對屏障","AES","skill","rare","aes_r_256",2, 0,0,14, 1,0,0,0, false,false,"uni_artifact_1",
         "獲得 14 點格擋與 1 層人工製品，抽 1 張牌。"},
        {"aes_r_final","終局突襲","AES","attack","rare","aes_r_final",2, 15,1,0, 1,0,0,0, false,false,"aes_14",
         "造成 15 點傷害，抽 1 張牌，同時點亮 ① 與 ④！"},
        {"aes_r_full_round","瞬發全陣","AES","skill","rare","aes_r_full_round",2, 0,0,0, 0,0,0,0, false,true,"aes_full_round",
         "立刻點亮全部矩陣步驟並觸發 AES 爆發！消耗。"},
        {"aes_r_starfall","星隕陣雨","AES","attack","rare","aes_r_starfall",2, 4,3,0, 0,0,0,0, true,false,"aes_3",
         "對全體造成 4 點傷害 3 次並施加 2 層侵蝕，點亮 ③。", false, false, false, false, 2},
        {"aes_r_archmage","矩陣主宰","AES","power","rare","aes_r_archmage",2, 0,0,0, 0,0,0,0, false,false,"power_aes_arch",
         "每回合開始自動點亮 1 個未點亮的矩陣步驟並獲 3 格擋。"},

        // AES 矩陣師：擴充卡牌
        {"aes_c_lookup","位元查表","AES","attack","common","aes_c_lookup",1, 6,1,0, 1,0,0,0, false,true,"aes_1",
         "造成 6 點傷害，抽 1 張牌。點亮 ① SubBytes。"},
        {"aes_c_row_shift","斜列滑移","AES","skill","common","aes_c_row_shift",1, 0,0,5, 0,0,1,0, false,false,"aes_2",
         "獲得 5 點格擋，給予目標 1 層易傷。點亮 ② ShiftRows。"},
        {"aes_c_parity","同位擴散","AES","attack","common","aes_c_parity",1, 5,1,0, 0,0,0,0, false,false,"aes_3",
         "造成 5 點傷害，施加 3 層侵蝕。點亮 ③ MixColumns。", false, false, false, false, 3},
        {"aes_c_xor_guard","互斥護壁","AES","skill","common","aes_c_xor_guard",1, 0,0,7, 0,0,0,0, false,false,"aes_4",
         "獲得 7 點格擋。點亮 ④ AddRoundKey。"},
        {"aes_c_seedbyte","起始位元","AES","attack","common","aes_c_seedbyte",1, 5,1,0, 0,0,0,0, false,false,"aes_1",
         "造成 5 點傷害。點亮 ① SubBytes。", false, false, true},
        {"aes_c_diagonal","斜對角脈衝","AES","attack","common","aes_c_diagonal",0, 3,1,0, 0,0,0,0, true,true,"aes_3",
         "對全體造成 3 點傷害。點亮 ③ MixColumns。"},
        {"aes_c_guardrow","陣列前衛","AES","skill","common","aes_c_guardrow",1, 0,0,6, 0,0,0,0, false,false,"aes_ready_guard",
         "獲得 6 點格擋。已點亮至少 2 步時額外獲得 3 點格擋。"},
        {"aes_c_queue","計算排程","AES","skill","common","aes_c_queue",0, 0,0,3, 0,0,0,0, false,true,"aes_burst_draw",
         "獲得 3 點格擋。若本回合已觸發 AES 爆發，下回合多抽 1 張牌。"},
        {"aes_u_double_lookup","交叉查表","AES","attack","uncommon","aes_u_double_lookup",2, 11,1,0, 0,0,0,0, false,false,"aes_13",
         "造成 11 點傷害。同時點亮 ① 與 ③。"},
        {"aes_u_key_shift","輪鑰移列","AES","skill","uncommon","aes_u_key_shift",2, 0,0,12, 0,0,0,2, false,false,"aes_24",
         "獲得 12 點格擋，給予目標 2 層虛弱。同時點亮 ② 與 ④。"},
        {"aes_u_crystal_key","晶鑰預置","AES","skill","uncommon","aes_u_crystal_key",1, 0,0,5, 0,0,0,0, false,false,"aes_4",
         "獲得 5 點格擋。點亮 ④ AddRoundKey。", false, false, false, true},
        {"aes_u_trace","輪次追蹤","AES","skill","uncommon","aes_u_trace",1, 0,0,3, 2,0,0,0, false,true,"aes_cascade",
         "獲得 3 點格擋，抽 2 張牌，點亮下一個未點亮的步驟。"},
        {"aes_u_key_burst","輪鑰散射","AES","attack","uncommon","aes_u_key_burst",2, 5,1,0, 0,0,0,0, true,false,"aes_4",
         "對全體造成 5 點傷害並施加 4 層侵蝕。點亮 ④ AddRoundKey。", false, false, false, false, 4},
        {"aes_u_matrix_probe","差分探針","AES","attack","uncommon","aes_u_matrix_probe",1, 6,1,0, 0,0,1,0, false,false,"aes_nova",
         "造成 6 點傷害，給予 1 層易傷。若已點亮至少 2 步或本回合已觸發 AES 爆發，抽 2 張牌。"},
        {"aes_u_cache_rows","矩陣暫存","AES","skill","uncommon","aes_u_cache_rows",1, 0,0,5, 0,0,0,0, false,false,"aes_ready_draw",
         "獲得 5 點格擋。已點亮至少 2 步時抽 2 張牌，否則抽 1 張。"},
        {"aes_u_quiet_lattice","靜態格陣","AES","skill","uncommon","aes_u_quiet_lattice",1, 0,0,5, 0,0,0,0, false,false,"aes_2_dex",
         "獲得 5 點格擋。若本回合已觸發 AES 爆發，獲得 1 層敏捷。點亮 ② ShiftRows。", false, false, true},
        {"aes_r_two_phase","雙相陣列","AES","attack","rare","aes_r_two_phase",2, 8,1,0, 0,0,0,0, true,false,"aes_13",
         "對全體造成 8 點傷害。同時點亮 ① 與 ③。"},
        {"aes_r_inverse","逆矩陣封存","AES","power","rare","aes_r_inverse",2, 0,0,0, 0,0,0,0, false,false,"power_aes_inverse",
         "每回合首次點亮新的矩陣步驟時，獲得 5 點格擋。"},
        {"aes_r_key_forge","預置密鑰環","AES","skill","rare","aes_r_key_forge",1, 0,0,0, 1,0,0,0, false,true,"aes_14",
         "抽 1 張牌，同時點亮 ① 與 ④。", false, false, true},
        {"aes_r_galois","有限域疾擊","AES","attack","rare","aes_r_galois",2, 4,3,0, 0,0,0,0, false,false,"aes_burst_strike",
         "造成 4 點傷害 3 次，點亮 ③ MixColumns。若本回合已觸發 AES 爆發，每擊追加 2 點傷害。"},

        // ==================== 無色卡（不屬於任何職業，僅於商店或事件出現：4 白 + 5 藍 + 4 金 = 13 張） ====================
        {"uni_c_sig","印記護盾","NEUTRAL","skill","common","uni_c_sig",1, 0,0,6, 1,0,0,0, false,false,"none",
         "獲得 6 點格擋，抽 1 張牌。"},
        {"uni_c_pad","輕甲填充","NEUTRAL","skill","common","uni_c_pad",0, 0,0,4, 1,0,0,0, false,true,"none",
         "獲得 4 點格擋，抽 1 張牌。消耗。"},
        {"uni_c_dart","飛針突刺","NEUTRAL","attack","common","uni_c_dart",0, 4,1,0, 0,0,1,0, false,false,"none",
         "造成 4 點傷害，給予 1 層易傷。"},
        {"uni_c_bandage","應急繃帶","NEUTRAL","skill","common","uni_c_bandage",0, 0,0,3, 0,0,0,0, false,true,"uni_heal_4",
         "獲得 3 點格擋並回復 4 點生命。消耗。"},
        {"uni_u_sha","聖光淨化","NEUTRAL","skill","uncommon","uni_u_sha",1, 4,1,8, 0,0,0,0, true,false,"cleanse_status",
         "消除狀態牌，獲得 8 點格擋，對全體造成 4 點傷害。"},
        {"uni_u_dh","靈力湧現","NEUTRAL","skill","uncommon","uni_u_dh",1, 0,0,6, 1,2,0,0, false,true,"none",
         "獲得 6 點格擋與 2 點能量，抽 1 張牌。消耗。"},
        {"uni_u_rc4","疾速透支","NEUTRAL","skill","uncommon","uni_u_rc4",0, 0,0,0, 2,1,0,0, false,true,"add_wep",
         "抽 2 張牌，獲得 1 點能量，將 1 張雜訊放入棄牌堆。消耗。"},
        {"uni_u_panacea","萬能解毒劑","NEUTRAL","skill","uncommon","uni_u_panacea",0, 0,0,0, 1,0,0,0, false,true,"uni_artifact_1",
         "獲得 1 層人工製品，抽 1 張牌。消耗。"},
        {"uni_u_draw_sword","亮劍","NEUTRAL","attack","uncommon","uni_u_draw_sword",0, 4,1,0, 1,0,0,0, false,false,"none",
         "造成 4 點傷害並抽 1 張牌。"},
        {"uni_u_clever_plan","妙計","NEUTRAL","skill","uncommon","uni_u_clever_plan",0, 0,0,3, 1,0,0,0, false,false,"none",
         "獲得 3 點格擋並抽 1 張牌。"},
        {"uni_u_mind_blast","牌庫衝擊","NEUTRAL","attack","uncommon","uni_u_mind_blast",1, 4,1,0, 0,0,0,0, false,false,"scale_draw_pile",
         "造成 4 點傷害，抽牌堆每有 1 張牌額外 +1 傷害。"},
        {"uni_r_rsa","破甲重錘","NEUTRAL","attack","rare","uni_r_rsa",2, 15,1,0, 0,0,2,2, false,false,"none",
         "造成 15 點傷害，給予 2 層易傷與 2 層虛弱。"},
        {"uni_r_otp","絕命密卷","NEUTRAL","skill","rare","uni_r_otp",0, 0,0,0, 1,0,2,2, true,true,"none",
         "對全體敵人給予 2 層易傷與 2 層虛弱，抽 1 張牌。消耗。"},
        {"uni_r_apotheosis","全軍鍛造","NEUTRAL","skill","rare","uni_r_apotheosis",2, 0,0,0, 0,0,0,0, false,true,"uni_upgrade_all",
         "本場戰鬥中，將手牌與牌堆中所有卡牌升級！消耗。"},
        {"uni_r_phantom_cloak","虛空斗篷","NEUTRAL","skill","rare","uni_r_phantom_cloak",1, 0,0,6, 0,0,0,0, false,true,"uni_intangible_1",
         "獲得 6 點格擋與 1 層無實體。虛無。消耗。", true},

        {"uni_r_bookworm","博覽群書","NEUTRAL","attack","rare","uni_r_bookworm",2, 10,1,0, 0,0,0,0, false,true,"beta_bookworm",
         "造成 10 點傷害。斬殺敵人時，永久升級牌組中隨機一張牌。消耗。"},

        // ==================== 事件專屬卡（僅於特定事件獲得：4 張） ====================
        {"evc_apparition","零知識幻影","NEUTRAL","skill","event","evc_apparition",1, 0,0,0, 0,0,0,0, false,true,"uni_intangible_1",
         "獲得 1 層無實體。虛無。消耗。", true},
        {"evc_bite","流量噬咬","NEUTRAL","attack","event","evc_bite",1, 7,1,0, 0,0,0,0, false,false,"evc_bite_heal",
         "造成 7 點傷害，回復 2 點生命。"},
        {"evc_jax","超頻注入","NEUTRAL","skill","event","evc_jax",0, 0,0,0, 0,0,0,0, false,false,"evc_jax_str",
         "失去 3 點生命，獲得 2 點力量。"},
        {"evc_ritual_dagger","儀式密刃","NEUTRAL","attack","event","evc_ritual_dagger",1, 15,1,0, 0,0,0,0, false,true,"evc_ritual_kill",
         "造成 15 點傷害。斬殺敵人時，永久增加 3 點傷害。消耗。"},

        // ==================== 狀態牌 ====================
        {"st_corrupt","竄改封包","STATUS","status","status","st_corrupt",1, 0,0,0, 0,0,0,0, false,true,"status_burn",
         "此卡回合結束時若還在手牌中，失去 3 點生命值。<br>消耗。"},
        {"st_wep","WEP 雜訊","STATUS","status","status","st_wep",1, 0,0,0, 0,0,0,0, false,true,"none",
         "消耗。"},
        {"st_daze","干擾雜波","STATUS","status","status","st_daze",0, 0,0,0, 0,0,0,0, false,false,"unplayable",
         "無法打出。<br>虛無。", true},

        // ==================== 詛咒牌 ====================
        {"cur_ascenders_bane","進階之災","CURSE","curse","curse","cur_ascenders_bane",0, 0,0,0, 0,0,0,0, false,false,"unplayable",
         "無法打出。<br>永恆。虛無。", true, true},
        {"cur_packet_echo","封包迴響","CURSE","curse","curse","curse_echo",0, 0,0,0, 0,0,0,0, false,false,"unplayable",
         "無法打出。", false, false, true},
        {"cur_latency","延遲回波","CURSE","curse","curse","curse_latency",0, 0,0,0, 0,0,0,0, false,false,"curse_weak",
         "無法打出。此卡回合結束時若還在手牌中，獲得 1 層虛弱，使下回合的攻擊傷害降低 25%。"},
        {"cur_heat_damage","餘熱灼痕","CURSE","curse","curse","curse_heat",0, 0,0,0, 0,0,0,0, false,false,"curse_damage",
         "無法打出。此卡回合結束時若還在手牌中，受到 2 點可格擋的傷害。"},
        {"cur_malformed","殘缺編碼","CURSE","curse","curse","curse_malformed",0, 0,0,0, 0,0,0,0, false,false,"unplayable",
         "無法打出。", true},
        {"cur_overcommit","資源死鎖","CURSE","curse","curse","curse_deadlock",0, 0,0,0, 0,0,0,0, false,false,"curse_play_limit",
         "無法打出。此牌在手中時，每回合最多打出 3 張牌。"},
        {"cur_integrity_break","校驗崩解","CURSE","curse","curse","curse_integrity",0, 0,0,0, 0,0,0,0, false,false,"curse_frail",
         "無法打出。此卡回合結束時若還在手牌中，獲得 1 層脆弱，使下回合從卡牌獲得的格擋降低 25%。"},
        {"cur_residual_load","殘留負載","CURSE","curse","curse","curse_residual",0, 0,0,0, 0,0,0,0, false,false,"curse_hand_hp",
         "無法打出。此卡回合結束時若還在手牌中，每張手牌使你失去 1 點生命。"},
        {"cur_weakling_proof","弱者的證明","CURSE","curse","curse","cur_weakling_proof",0, 0,0,0, 0,0,0,0, false,false,"unplayable",
         "無法打出。保留。永恆。", false, true, false, true},
        {"cur_dead_payload","無效載荷","CURSE","curse","curse","curse_payload",0, 0,0,0, 0,0,0,0, false,false,"unplayable",
         "無法打出。"}
    };
}

std::vector<Relic> buildRelics() {
    return {
        // 初始遺物 (starter — 3 件)
        {"rel_ip","初始排列 (IP)","starter","🔥","每場戰鬥第 1 回合額外抽 1 張牌。",0},
        {"rel_ede","E-D-E 裝甲","starter","🛡️","每打出 1 張牌，循環前進 1 步。完成 E→D→E 時獲得 4 點格擋。戰鬥獲勝後回復 5 點生命。",0},
        {"rel_fips","Rijndael 核心","starter","💠","每戰首回合 +1 能量；AES 爆發額外 +3 格擋。",0},

        // 普通遺物 (common — 15 件)
        {"rel_ca","CA 憑證","common","🏛️","每場戰鬥開始時獲得 6 點格擋。",110},
        {"rel_dh","秘密通道","common","🔗","每次戰鬥勝利後回復 5 點生命。",110},
        {"rel_salt","隨機加鹽","common","🧂","每場戰鬥開始時，所有敵人獲得 1 層虛弱。",105},
        {"rel_iv","初始向量 (IV)","common","🎲","每場戰鬥第 1 回合額外獲得 1 點能量。",120},
        {"rel_checksum","校驗和徽章","common","✅","每場戰鬥打出的第 1 張技能牌額外 +4 格擋。",115},
        {"rel_iron_core","鐵壁核心","common","🪨","回合結束時若你沒有格擋，自動獲得 5 點格擋。",115},
        {"rel_whet_charm","淬火護符","common","🗡️","每場戰鬥打出的第 1 張攻擊牌，額外給予目標 1 層易傷。",120},
        {"rel_coin_pouch","加密錢袋","common","👝","每次普通或精英戰鬥勝利時，額外獲得 12 金幣。",110},
        {"rel_load_balancer","分流負載器","common","🔀","開戰時，每多一名敵人（從第二名起）獲得 8 點格擋，最多 12 點。",115},
        {"rel_packet_buffer","封包緩衝器","common","🧰","每回合首次抽到狀態牌時，獲得 4 點格擋並多抽 1 張牌。",120},
        {"rel_cache_line","快取預取線","common","📦","每場戰鬥第 2 回合開始時，額外獲得 1 點能量。",115},
        {"rel_thorn_fw","尖刺防火牆","common","🌵","每當受到敵人攻擊時，反彈 3 點穿透傷害給攻擊者。",115},
        {"rel_handshake","三向握手章","common","🤝","每場戰鬥開始時，若生命值 ≤ 50%，獲得 10 點格擋與 1 點力量。",110},
        {"rel_vital_patch","備援補丁","common","🩹","拾取時立即獲得 +7 最大生命並回復 7 點生命。",110},
        {"rel_key_ringlet","快捷索引環","common","💍","每場戰鬥打出的第 1 張能力牌或消耗牌，額外抽 1 張牌。",115},

        // 罕見遺物 (uncommon — 15 件)
        {"rel_sha","雜湊印章","uncommon","🧾","回合結束時每剩 1 點能量，轉為 5 點格擋。",155},
        {"rel_snow","雪崩效應","uncommon","❄️","每給予敵人易傷時，額外造成 4 點傷害。",160},
        {"rel_nonce","一次性 Nonce","uncommon","⏱️","每場戰鬥打出的第 1 張攻擊牌傷害 +5。",150},
        {"rel_hmac","HMAC 印記","uncommon","🔏","每回合打出第 3 張牌時，獲得 5 點格擋。",165},
        {"rel_padding","區塊填充","uncommon","🧱","在營火選擇休息時，額外多回復 10 點生命。",150},
        {"rel_shuriken","連擊齒輪","uncommon","⚙️","單回合打出第 3 張攻擊牌時，本場戰鬥獲得 1 點力量。",165},
        {"rel_kunai","護身羅盤","uncommon","🧭","單回合打出第 3 張技能牌時，獲得 5 點格擋。",165},
        {"rel_ash_urn","餘燼骨灰盒","uncommon","⚱️","每當有牌進消耗堆（含虛無），回復 2 生命（每戰最多 8 點）。",160},
        {"rel_surge_limiter","突波限流器","uncommon","🔌","敵方連擊的第二擊起，每擊的格擋前傷害降低 2 點（最低 1 點）。",170},
        {"rel_rollback_index","還原索引","uncommon","⏪","每戰首次受到敵人施加的易傷、虛弱、脆弱或侵蝕時，下回合多獲 1 點能量並多抽 1 張牌。",165},
        {"rel_mummified_bus","匯流排殘影","uncommon","🖐️","每當打出能力牌時，隨機使手牌中 1 張費用大於 0 的牌本回合費用變為 0。",165},
        {"rel_ornamental_fan","扇形散熱片","uncommon","🪭","單回合打出第 3 張攻擊牌時，獲得 6 點格擋。",160},
        {"rel_meat_bone","緊急復原晶體","uncommon","🍖","戰鬥勝利時若生命值 ≤ 50%，額外回復 10 點生命。",165},
        {"rel_toxic_stream","腐蝕封包噴嘴","uncommon","🧪","每場戰鬥開始時，給予所有敵人 3 層侵蝕。",155},
        {"rel_horn_cleat","延遲防壁鐘","uncommon","⚓","每場戰鬥第 2 回合開始時，自動獲得 12 點格擋。",165},

        // 稀有遺物 (rare — 15 件)
        {"rel_rsa","RSA 金鑰對","rare","🔑","每累計打出 4 張攻擊牌，對所有敵人造成 7 點傷害。",210},
        {"rel_kerck","公開原則","rare","⚔️","所有攻擊牌基礎傷害 +2。",220},
        {"rel_quantum","量子運算核","rare","⚛️","每逢第 3 的倍數回合開始時，獲得 1 能量並抽 1 張牌。",230},
        {"rel_zero","零知識證明","rare","👁️","當你的格擋完全擋下敵人攻擊時，反擊該敵人 6 點傷害。",215},
        {"rel_phoenix","備份金鑰","rare","🦅","每場戰鬥第 1 次受到致命傷害時免死，回復 25% 生命並獲 10 格擋。",240},
        {"rel_clockwork","淨化發條","rare","🕰️","每場戰鬥開始時獲得 1 層人工製品（抵禦 1 次負面狀態）。",225},
        {"rel_pen_nib","第八擊印記","rare","✒️","每累計打出 8 張攻擊牌，第 8 張攻擊牌傷害加倍！",235},
        {"rel_incense","幽影香爐","rare","🪔","每經過 6 個玩家回合，自動獲得 1 層無實體（受到所有傷害降為 1）。",235},
        {"rel_panacea_core","純淨核心","rare","🧿","每場戰鬥開始時獲得 1 層人工製品與 8 點格擋。",230},
        {"rel_cipher_wedge","破陣楔","rare","🧩","每回合首次用傷害打破敵人的格擋時，獲得 1 點能量並抽 1 張牌。",220},
        {"rel_stabilizer","穩壓核心","rare","🔋","每場戰鬥第 4 回合開始時，獲得 8 點格擋、1 點力量與 1 點敏捷。",230},
        {"rel_calipers","校準卡尺","rare","📐","回合結束時不再清空全部格擋，而是最多損失 15 點格擋。",230},
        {"rel_tungsten_rod","鎢合金屏蔽桿","rare","🔩","每當你即將失去生命值時，此次失去的生命值減少 1 點。",240},
        {"rel_pocketwatch","同步計時錶","rare","⌚","若上回合你最多只打出 3 張牌，下回合開始時額外抽 2 張牌。",225},
        {"rel_ice_cream","冰淇淋","rare","🍨","回合結束時，剩餘能量保留至下一個回合。",230},
        {"rel_torii_gate","鳥居過濾閘","rare","⛩️","每當受到 2～5 點未格擋的敵方攻擊傷害時，該次傷害降為 1 點。",235},

        // 事件遺物 (event — 10 件，僅限事件取得)
        {"rel_lament","守護者悲嘆","event","🐋","接下來 3 場戰鬥中的敵人只有 1 點生命！",0},
        {"rel_wang_draw","虛式：王","event","👑","拾取時最大生命值變為原本的 60%。戰鬥首回合多抽 2 張牌，之後每回合多抽 1 張。",0},
        {"rel_wang_vault","王之寶庫","event","🏺","拾起時失去 30 點生命，增加 3 格藥水欄並填滿所有空位。",0},
        {"rel_brave_proof","勇者的證明","event","🗡️","此後加入牌組的可升級卡牌一律升級。",0},
        {"rel_black_poodle","黑貴賓","event","🐩","每場戰鬥召喚 6 生命的黑貴賓。每個我方回合開始時最大生命 +1，每回合攻擊隨機敵人 6 或 7 點，並替你承受生命傷害。",0},
        {"rel_bloodkey","血契密鑰","event","🩸","所有攻擊牌基礎傷害 +3，但每場戰鬥開始時失去 3 生命。",0},
        {"rel_mirror","魔鏡雜湊","event","🪞","從寶箱或事件獲得金幣時，額外多獲得 35 金幣。",0},
        {"rel_cipher_tome","古密典殘頁","event","📘","每場戰鬥第 2 回合開始時，額外抽 1 張牌並獲得 4 點格擋。",0},
        {"rel_golden_idol","黃金密鑰神像","event","🏆","每次戰鬥勝利時，獲得的金幣額外增加 25%。",0},
        {"rel_necronomicon","死靈重播典","event","📕","每回合首次打出費用 ≥ 2 的攻擊牌時，額外重複觸發一次其攻擊傷害！",0},
        {"rel_enchiridion","秘典索引","event","📗","每場戰鬥開始時，隨機將 1 張 0 費的本職業能力牌加入手牌。",0},
        {"rel_mutagen","突變強化核","event","🧬","每場戰鬥第 1 回合獲得 3 點力量，第 1 回合結束時移除。",0},
        {"rel_odd_mushroom","異常抗性菌核","event","🍄","處於易傷狀態時，額外承受的傷害由 +50% 降低為 +25%。",0},
        {"rel_red_mask","赤紅加密面具","event","🎭","每場戰鬥開始時，給予所有敵人 1 層易傷。",0},
        {"rel_codename_lee","終焉「CodeName:Lee」","event","🕶️","純紀念遺物，沒有任何效果。送給跨越終焉、直面真相的挑戰者。",0},

        // 商店遺物 (shop — 4 件，僅限商店購得)
        {"rel_vip","CA 貴賓憑證","shop","💳","商店中所有卡牌、遺物與移牌服務享 75 折優惠。",120},
        {"rel_abacus","模數算盤","shop","🧮","每當棄牌堆洗回抽牌堆時，獲得 6 點格擋。",140},
        {"rel_keyring","萬用鑰匙圈","shop","🗝️","每場戰鬥首回合抽牌後，隨機 1 張手牌本場費用變為 0。",155},
        {"rel_hourglass","密文沙漏","shop","⏳","每回合開始時，對所有敵人造成 3 點穿透傷害。",145}
    };
}

std::vector<Enemy> buildEnemies() {
    return {
        // 弱怪池 (Easy Pool - 前 3 戰)
        {"en_sniff","監聽史萊姆","easy","slime_blue", 26, 7, 7,"sniff"},
        {"en_mod","竄改史萊姆","easy","slime_green", 30, 8, 6,"mod"},
        {"en_cto","密文窺探者","easy","eye", 34, 8, 9,"cto"},
        {"en_mite","雜訊蠕蟲","easy","worm", 30, 8, 8,"mite"},
        {"en_leech","流量吸血蟲","easy","leech", 34, 7, 7,"leech"},
        // 強怪池 (Hard Pool - 第 4 戰起)
        {"en_jam","阻斷傀儡","hard","golem", 52, 13, 12,"jam"},
        {"en_forge","偽造幽影","hard","phantom", 56, 10, 11,"forge"},
        {"en_cca","逆向分析者","hard","eye", 54, 12, 11,"cca"},
        {"en_hound","暴力獵犬","hard","hound", 52, 9, 9,"hound"},
        {"en_sentry","重裝防火哨兵","hard","sentry", 64, 15, 15,"sentry"},
        {"en_wraith","時序側信道幽靈","hard","wraith", 56, 11, 11,"wraith"},
        {"en_golem","校驗魔像","hard","verify_golem", 58, 11, 12,"golem", 1},
        // 精英強敵池 (3 精英，連續遇敵不重複)
        {"en_kpa","明文獵手","elite","elite_hunter", 100, 14, 0,"kpa"},
        {"en_cpa","神諭魔像","elite","elite_obelisk", 50, 11, 11,"cpa"},
        {"en_nemesis","虛影密使","elite","elite_nemesis", 70, 12, 10,"nemesis"},
        // 塔頂首領池（每局隨機抽出 1 隻作為該局首領）
        {"en_boss","暴力破解巨像","boss","boss_colossus", 168, 16, 16,"boss"},
        {"en_boss_mitm","中間人幻影 (MITM)","boss","boss_mitm", 120, 25, 16,"boss_mitm", 1},
        {"en_boss_ddos","洪流核心 (DDoS)","boss","boss_ddos", 162, 15, 14,"boss_ddos"},
        // ==================== 第一幕變體「人類之都」敵人池 ====================
        // 人類之都：弱怪池 (5 種，難度對齊密文迴廊)
        {"en_hc_pickpocket","街巷竊密賊","easy","hc_pickpocket", 25, 6, 6,"hc_pickpocket"},
        {"en_hc_crier","流言報信員","easy","hc_crier", 27, 5, 5,"hc_crier"},
        {"en_hc_guard","城門稽查兵","easy","hc_guard", 32, 7, 8,"hc_guard"},
        {"en_hc_pigeon","明文信鴿","easy","hc_pigeon", 21, 4, 5,"hc_pigeon"},
        {"en_hc_taxman","城邦稅吏","easy","hc_taxman", 30, 7, 7,"hc_taxman"},
        // 人類之都：強怪池 (7 種，支援至多 3 敵編隊)
        {"en_hc_knight","聖殿明文騎士","hard","hc_knight", 56, 11, 12,"hc_knight"},
        {"en_hc_phisher","假面說客","hard","hc_phisher", 48, 9, 9,"hc_phisher"},
        {"en_hc_alchemist","都城鍊金術士","hard","hc_alchemist", 46, 10, 8,"hc_alchemist"},
        {"en_hc_bell","鐘樓敲鐘人","hard","hc_bell", 52, 11, 11,"hc_bell", 1},
        {"en_hc_thug","暗巷打手","hard","hc_thug", 42, 8, 7,"hc_thug"},
        {"en_hc_sniper","高塔弩手","hard","hc_sniper", 38, 12, 7,"hc_sniper"},
        {"en_hc_carriage","鐵甲押運車","hard","hc_carriage", 58, 12, 13,"hc_carriage"},
        // 人類之都：3 菁英（含群怪菁英「市集三議會」、分裂菁英「黃金偶劇師」＋「失控木偶」）
        {"en_hc_council_tax","議會・收稅官","elite","hc_council_tax", 34, 7, 7,"hc_council_tax"},
        {"en_hc_council_judge","議會・大法官","elite","hc_council_judge", 38, 10, 8,"hc_council_judge"},
        {"en_hc_council_herald","議會・宣講官","elite","hc_council_herald", 32, 8, 7,"hc_council_herald"},
        {"en_hc_sentinel","活體鐘樓守望","elite","hc_sentinel", 74, 11, 10,"hc_sentinel"},
        {"en_hc_puppeteer","黃金偶劇師","elite","hc_puppeteer", 66, 10, 10,"hc_puppeteer"},
        {"en_hc_puppet","失控木偶","elite","hc_puppet", 17, 6, 0,"hc_puppet"},
        // 人類之都：3 首領（含群怪首領「王城雙子星」）
        {"en_hc_boss_inquisitor","大教堂審判官","boss","hc_boss_inquisitor", 152, 16, 13,"hc_boss_inquisitor", 1},
        {"en_hc_boss_automaton","皇城鐘錶巨龍","boss","hc_boss_automaton", 162, 14, 15,"hc_boss_automaton"},
        {"en_hc_boss_twin_sun","白晝劍聖・索爾","boss","hc_boss_twin_sun", 86, 14, 11,"hc_boss_twin_sun"},
        {"en_hc_boss_twin_moon","永夜策士・露娜","boss","hc_boss_twin_moon", 82, 11, 8,"hc_boss_twin_moon", 1},
        // 終焉雙守衛與首領
        {"en_lee_left","終焉「Lee之左手」","elite","lee_left", 68, 11, 11,"lee_left", 1},
        {"en_lee_right","終焉「Lee之右手」","elite","lee_right", 78, 11, 8,"lee_right", 1},
        {"en_black_poodle","黑貴賓","elite","black_poodle",67,6,0,"black_poodle"},
        {"en_final_boss","終焉「CodeName:Lee」","final_boss","boss_final", 220, 18, 18,"final_boss", 2},
        {"en_primordial_wang","原初之王:王條悟","final_boss","boss_wang_form2", 666, 45, 0,"boss_primordial_wang", 0}
    };
}

std::vector<GameEvent> buildEvents() {
    return {
        {
            "ev_black_poodle","黑貴賓",
            "在你的路上，出現了一隻可愛的黑貴賓。牠坐在石階上搖尾巴。要帶牠走嗎？",
            "帶牠走", "獲得事件遺物【黑貴賓】", "poodle_adopt",
            "與牠戰鬥，讓牠臣服", "進入菁英戰。勝利可獲得【黑貴賓】和菁英戰獎勵", "poodle_fight",
            "", "", ""
        },
        {
            "ev_royal_bath","王的浴水場",
            "青銅浴池依然冒著蒸氣。池邊刻著一行字：飲上一口可恢復體力。若敢浸入池中，每多待一刻都要再付出一些代價。",
            "泡澡", "最大生命 +2，失去 6 點生命", "bath_soak",
            "飲用池水", "回復最大生命的 20%", "bath_drink",
            "", "", ""
        },
        {
            "ev_face_fear","直面深處的恐懼",
            "石門的另一側是一條直通終焉的窄階。門邊有一把刻著勇氣二字的刀，角落散落著前人留下的金幣。",
            "推開石門", "立刻進入第二章「終焉」", "fear_jump",
            "負傷前行", "失去目前生命的 50%，獲得【勇者的證明】", "fear_brave",
            "拾起金幣後離開", "獲得 67 金幣與【弱者的證明】", "fear_leave"
        },
        {
            "ev_abandoned_post","廢棄的驛站",
            "褪色的驛旗掛在牆上，櫃檯後還有幾瓶用蠟密封的藥水。樓梯下的長椅正好能歇腳。",
            "找一瓶藥水", "獲得一瓶隨機藥水", "post_potion",
            "歇一會兒", "回復 6 點生命", "post_rest",
            "繼續前進", "", "leave"
        },
        {
            "ev_altar","神秘的加密祭壇",
            "你在幽暗的石室深處發現一座燃著暗紅燭火的金鑰祭壇，石碑上刻著古老的血契符文。",
            "締結血契（失去 8 生命）", "獲得事件遺物【血契密鑰】", "get_bloodkey",
            "祈禱並校驗牌組（花費 30 金幣）", "隨機升級至多 2 張卡牌", "upgrade_2",
            "直接離開", "不受任何影響", "leave"
        },
        {
            "ev_vault","未上鎖的金庫",
            "厚重的鋼鐵金庫門微微敞開，微光從門縫傾瀉而出，裡頭散落著金幣、魔鏡盒與失傳的無色卷軸。",
            "帶走鏡面盒與金幣", "獲得事件遺物【魔鏡雜湊】+ 40 金幣", "get_mirror",
            "帶走失傳卷軸", "獲得 1 張隨機無色卡並回復 8 生命", "neutral_heal",
            "小心繞過", "不受任何影響", "leave"
        },
        {
            "ev_forge","古老的熔爐",
            "牆角燃燒著永不熄滅的幽藍靈火，鐵砧旁散發著重鑄金鑰結構的炙熱氣息。",
            "投入 1 張多餘的牌", "從牌組移除 1 張牌", "remove_card",
            "淬火強化", "隨機升級 1 張卡牌 + 獲得 25 金幣", "up1_gold40",
            "烤火休息", "回復 12 點生命", "heal_12"
        },
        {
            "ev_merchant","迷路的暗巷商販",
            "提著幽綠提燈的斗篷商販從石柱陰影中走出，低聲問道：「想要點不屬於任何流派的秘術嗎？」",
            "花費 75 金幣交易", "獲得 1 件隨機遺物", "buy_relic_75",
            "免費索取加速捲軸", "獲得無色卡【疾速透支】+ 25 金幣", "get_rc4",
            "禮貌拒絕", "不受任何影響", "leave"
        },
        {
            "ev_oracle","靜默的密文神諭",
            "半空中懸浮著一顆散發蒼藍光暈的巨大晶眼，四周石碑低鳴著無法破解的隨機亂數。",
            "接受神諭洗禮（失去 6 生命）", "獲得無色金卡【絕命密卷】", "get_otp",
            "聆聽鍛造低語（花費 45 金幣）", "自選 1 張卡牌進行鍛造升級", "forge_pick_45",
            "取走石碑殘頁（失去 5 生命）", "獲得事件遺物【古密典殘頁】", "get_cipher_tome"
        },
        {
            "ev_library","遺忘的密碼圖書館",
            "高聳入雲的陰暗書架間漂浮著無數古老法典，書頁翻動聲中透出一縷金光。",
            "翻閱禁書區", "從 3 張無色卡中挑選 1 張加入牌組", "pick_colorless_3",
            "研讀防護秘典", "獲得無色卡【印記護盾】並回復 8 生命", "get_sig_heal",
            "靜心休憩", "回復 16 點生命", "heal_16"
        },
        {
            "ev_shrine","破損的金鑰神龕",
            "一座裂開的黑曜石神龕正不斷溢散著紫色虛無微塵，神龕石盆內映照出古老協商協議的徽記。",
            "重編一張卡牌（花費 40 金幣）", "自選 1 張牌，隨機轉化成同職業、同類別（一般牌／詛咒）的牌", "transform_40",
            "觸碰黑曜裂縫（最大生命 -5）", "獲得 1 件隨機罕見或稀有遺物", "maxhp_relic",
            "整理供品", "獲得 75 金幣", "gold_75"
        },
        {
            "ev_shadow_duel","鏡像幻影的試煉",
            "長廊盡頭的巨鏡浮現出與你一模一樣的紫色幻影，它舉起閃爍金光的無色巨劍向你致意。",
            "硬接幻影一擊（失去 9 生命）", "獲得無色金卡【破甲重錘】", "get_rsa_9",
            "以舊換新", "從牌組移除 1 張牌，並獲得無色卡【輕甲填充】", "swap_pad",
            "轉身離去", "不受任何影響", "leave"
        },
        // ==================== 新增 10 個原版 Slay the Spire 風格事件 ====================
        {
            "ev_big_fish","失控的封包串流",
            "迴廊半空中懸浮著三枚閃爍不同色澤的加密膠囊：翠綠的修復載荷、金黃的擴容核心，以及沉重漆黑的未知遺物盒。",
            "擷取修復封包", "回復 33% 最大生命", "bf_heal",
            "吞噬擴容金鑰", "最大生命 +5", "bf_maxhp",
            "撬開黑盒載荷", "獲得 1 件隨機遺物", "bf_box"
        },
        {
            "ev_golden_idol","黃金密鑰神像",
            "狹窄石廳中央的高台上矗立著一尊純金鑄造的密碼輪盤神像，四周磚縫隱約傳來重錘機關的齒輪低鳴。",
            "硬頂機關奪取神像（失去 12 生命）", "獲得事件遺物【黃金密鑰神像】", "gi_take_hp",
            "縮身閃避奪取（最大生命 -6）", "獲得事件遺物【黃金密鑰神像】", "gi_take_maxhp",
            "保持警惕離開", "不受任何影響", "leave"
        },
        {
            "ev_serpent","協議仲介蛇影",
            "一道纏繞著翠綠光纖的巨大蛇影自拱門垂下，發出嘶嘶雜訊：「只要簽下這份微不足道的附加條款，這袋金幣就全是你的……」",
            "簽署附加條款", "獲得 140 金幣", "serp_gold",
            "反向切斷協議（花費 50 金幣）", "從牌組永久移除 1 張牌", "serp_remove",
            "無視並離開", "不受任何影響", "leave"
        },
        {
            "ev_living_wall","活體防火牆",
            "三張由藍紫資料流凝結而成的巨大面孔自石壁浮現，齊聲低語：「旅人啊，你渴望遺忘、重塑，還是精進？」",
            "遺忘", "從牌組永久移除 1 張牌", "remove_card",
            "重塑", "自選 1 張牌，隨機轉化為同職業的新牌", "lw_transform",
            "精進", "自選 1 張牌進行鍛造升級", "lw_upgrade"
        },
        {
            "ev_council_ghosts","零知識幽靈議會",
            "數名半透明的蒙面幽靈環繞著微光圓桌，他們舉起純白密鑰向你招手：「交出部分實體生命，換取穿梭虛空的無實體權限吧。」",
            "接受虛空契約（最大生命 -30%）", "獲得 3 張事件卡【零知識幻影】", "ghost_accept",
            "交換單次通行憑證（失去 7 生命）", "獲得稀有藥水【幽靈瓶】（欄滿改獲 1 張零知識幻影）", "ghost_potion",
            "拒絕並離去", "不受任何影響", "leave"
        },
        {
            "ev_vampires","流量噬咬者集會",
            "暗紅資料管道中走出幾名雙眼泛紅的寄生獵手，為首者遞來赤紅封包：「拋棄原始打擊，加入我們，成為永不枯竭的吸血節點吧。」",
            "接受寄生轉化（最大生命 -20%）", "將所有初始攻擊牌替換為事件卡【流量噬咬】", "vamp_accept",
            "僅擷取一管樣本（失去 6 生命）", "獲得 1 張事件卡【流量噬咬】", "vamp_sample",
            "禮貌拒絕", "不受任何影響", "leave"
        },
        {
            "ev_cursed_tome","禁忌核心手冊",
            "黑曜石座上攤開著一本自動改寫頁碼的漆黑原典，每翻閱一章都在吞噬你的生命力，卻也封印著能顛覆塔頂的禁忌遺物。",
            "強讀終章「雙重重播」（失去 14 生命）", "獲得事件遺物【死靈重播典】", "tome_necro",
            "抄錄首章「秘典摘要」（失去 9 生命）", "獲得事件遺物【秘典索引】", "tome_ench",
            "闔上書本離開", "不受任何影響", "leave"
        },
        {
            "ev_jax_lab","地下超頻實驗室",
            "擺滿液冷管道的地下工作台旁，一名瘋狂硬體改造師高舉發光試劑：「想要突破協議上限的爆發力量嗎？隨時歡迎試藥！」",
            "注射超頻核心（J.A.X.）", "獲得事件卡【超頻注入】", "jax_card",
            "參與結構重組試驗", "隨機將牌組中 2 張牌轉化為新牌", "jax_transform2",
            "植入脈衝突變體", "獲得事件遺物【突變強化核】", "jax_mutagen"
        },
        {
            "ev_mushrooms","催眠雜訊菌叢",
            "潮濕的伺服器通道長滿散發霓虹微光的奇異菌絲，空氣中瀰漫著能干擾防禦感知的奇異波動。",
            "踩碎菌核奪取標本（失去 10 生命）", "獲得事件遺物【異常抗性菌核】", "mush_stomp",
            "吞食螢光菌絲", "回復 25% 最大生命", "mush_eat",
            "屏息繞行", "不受任何影響", "leave"
        },
        {
            "ev_sensory_stone","全息記憶方碑",
            "一塊四面流轉古老網路封包記憶的漆黑方碑矗立殿堂正中，觸碰它能喚醒失傳秘術，或凝結出一把越戰越鋒利的儀式光刃。",
            "凝聚儀式光刃（失去 7 生命）", "獲得事件卡【儀式密刃】", "stone_dagger",
            "刻印赤紅協定（花費 60 金幣）", "獲得事件遺物【赤紅加密面具】", "stone_mask",
            "輕觸表層記憶", "從 3 張無色卡中挑選 1 張加入牌組", "pick_colorless_3"
        },
        // ==================== 第一幕變體「人類之都」專屬事件池（21 個 + 共用黑貴賓 = 22 個） ====================
        {
            "ev_hc_fountain","王城許願噴泉",
            "白石廣場中央的青銅噴泉流淌著微溫泉水，池底閃爍著無數旅人投下的金幣與許願牌。",
            "投幣許願（花費 25 金幣）", "獲得 1 瓶隨機藥水並隨機升級 1 張牌", "hc_fountain_wish",
            "掬飲清泉", "回復 22% 最大生命", "hc_fountain_drink",
            "撈起池底金幣（失去 6 生命）", "獲得 55 金幣", "hc_fountain_grab"
        },
        {
            "ev_hc_tavern","喧鬧的明文酒館",
            "推開橡木門，壁爐火光與骰子碰撞聲迎面而來。角落的情報販子朝你舉起酒杯。",
            "暢飲麥酒休整", "回復 14 點生命", "hc_tavern_rest",
            "下注擲骰（花費 35 金幣）", "獲得 1 件隨機普通或罕見遺物", "hc_tavern_gamble",
            "交換街頭情報", "從 3 張本職業牌中挑選 1 張加入牌組", "hc_tavern_card"
        },
        {
            "ev_hc_clocktower","停擺的大鐘樓",
            "高聳的鐘樓內部齒輪凝滯，唯有中央主發條仍在低鳴，鐘面旁刻著古老的時間加密公式。",
            "上緊主發條（失去 5 生命）", "獲得事件遺物【古密典殘頁】", "get_cipher_tome",
            "拆下青銅齒輪", "獲得 65 金幣", "hc_clock_gold",
            "在鐘室靜坐調息", "回復 10 點生命並隨機升級 1 張牌", "hc_clock_rest"
        },
        {
            "ev_hc_market","黃昏露天市集",
            "琥珀燈火點亮整條石板長街，戴著銅眼鏡的攤販悄聲打開一隻貼滿封蠟的木箱。",
            "買下封蠟木箱（花費 75 金幣）", "獲得 1 件隨機遺物", "buy_relic_75",
            "典當一張舊牌", "從牌組移除 1 張牌並獲得 25 金幣", "hc_market_sell",
            "隨意逛逛後離開", "不受任何影響", "leave"
        },
        {
            "ev_hc_cathedral","白石大教堂",
            "彩繪玻璃灑下紫金色暮光，管風琴低沉迴盪。莊嚴的石壇前懸掛著一柄無名天平。",
            "向聖壇懺悔", "從牌組永久移除 1 張牌", "remove_card",
            "獻上奉獻金（花費 45 金幣）", "自選 1 張卡牌進行鍛造升級", "forge_pick_45",
            "接受暮光祈福", "回復 25% 最大生命", "hc_cathedral_heal"
        },
        {
            "ev_hc_theater","木偶劇院後台",
            "空無一人的劇院後台掛滿華麗戲服，化妝鏡前擺著一副滲出微光的赤紅戲具與幾瓶道具藥水。",
            "戴上赤紅戲具（花費 60 金幣）", "獲得事件遺物【赤紅加密面具】", "stone_mask",
            "改寫演出劇本", "自選 1 張牌，隨機轉化為同職業的新牌", "lw_transform",
            "帶走道具藥瓶", "獲得 1 瓶隨機藥水", "post_potion"
        },
        {
            "ev_hc_foundry","王家鑄幣廠",
            "炙熱的青銅鑄模整齊排列，金水在溝槽中流動。值夜工匠向你比出保密手勢。",
            "重鑄武器（失去 6 生命）", "自選 1 張卡牌進行鍛造升級", "hc_foundry_forge",
            "暗中夾帶金錠", "獲得 130 金幣", "hc_foundry_steal",
            "禮貌告辭", "不受任何影響", "leave"
        },
        {
            "ev_hc_alley_duel","暗巷劍客",
            "斗篷劍客倚在濕潤石牆邊擦拭重劍：「想在人類之都活下去，光會算數可不夠。接我三招嗎？」",
            "硬接三招試煉（失去 9 生命）", "獲得無色金卡【破甲重錘】", "get_rsa_9",
            "互換劍術筆記", "從 3 張無色卡中挑選 1 張加入牌組", "pick_colorless_3",
            "拱手離開", "不受任何影響", "leave"
        },
        {
            "ev_hc_apothecary","都城藥劑工坊",
            "玻璃蒸餾瓶裡冒泡著翡翠與湛藍藥液，白髮調藥師興致勃勃地推來兩管試劑。",
            "試飲實驗藥劑（失去 7 生命）", "獲得 2 瓶隨機藥水", "hc_apoth_brew",
            "購買淨化草藥（花費 40 金幣）", "回復 32% 最大生命", "hc_apoth_heal",
            "婉拒離開", "不受任何影響", "leave"
        },
        {
            "ev_hc_bazaar_mirror","占卜師的水晶帳棚",
            "紫金布簾後，盲眼占卜師的銀鏡映出你手中最鋒利的底牌。",
            "映照分身牌影（失去 7 生命）", "自選牌組中 1 張牌，複製並加入牌組", "hc_mirror_dup",
            "購入魔鏡護符（花費 45 金幣）", "獲得事件遺物【魔鏡雜湊】", "hc_mirror_relic",
            "走出帳棚", "不受任何影響", "leave"
        },
        {
            "ev_hc_beggar","城門口的盲眼詩人",
            "石拱門下，老詩人抱著魯特琴低吟明文王國興衰的歌謠，腳邊放著一只磨損的銅碗。",
            "施捨銅幣（花費 45 金幣）", "從牌組永久移除 1 張牌", "hc_beggar_remove",
            "坐下聆聽史詩", "獲得無色卡【印記護盾】並回復 8 生命", "get_sig_heal",
            "點頭致意後離開", "不受任何影響", "leave"
        },
        {
            "ev_hc_archives","城邦戶籍檔案室",
            "高牆塞滿泛黃捲軸與公文匣，書桌上攤開著一枚尚溫熱的王室密印。",
            "抄錄王室密卷（失去 6 生命）", "獲得無色金卡【絕命密卷】", "get_otp",
            "改寫檔案登錄（花費 40 金幣）", "自選 1 張牌，隨機轉化成同職業、同類別的牌", "transform_40",
            "搜刮抽屜零錢", "獲得 60 金幣", "hc_archives_gold"
        },
        {
            "ev_hc_sewer_gate","通往深淵的密道",
            "石板廣場下方的鐵柵已被撬開，冷風裹挾著終焉的氣息湧出。門栓旁插著一柄勇者短劍與沉重錢袋。",
            "步入地下密道", "立刻進入第二章「終焉」", "fear_jump",
            "奪劍負傷前行", "失去目前生命的 50%，獲得【勇者的證明】", "fear_brave",
            "拿走金袋並關門", "獲得 67 金幣與【弱者的證明】", "fear_leave"
        },
        {
            "ev_hc_guild_trial","傭兵公會懸賞欄",
            "厚重木板上釘滿蠟封懸賞令，最上方那張沾著乾涸血印的契約承諾賦予驚人戰力。",
            "簽下血契委託（失去 8 生命）", "獲得事件遺物【血契密鑰】", "get_bloodkey",
            "領取公會急難補給", "回復 10 生命並獲得無色卡【輕甲填充】", "hc_guild_supply",
            "轉身離去", "不受任何影響", "leave"
        },
        {
            "ev_hc_noble_banquet","貴族假面晚宴",
            "水晶吊燈照耀大理石大廳，戴著金面具的貴族端著紅酒與純金密鑰神像談笑風生。",
            "舉杯暢飲佳釀（失去 6 生命）", "最大生命 +6", "hc_banquet_toast",
            "趁亂奪走黃金神像（最大生命 -6）", "獲得事件遺物【黃金密鑰神像】", "gi_take_maxhp",
            "低調離席", "不受任何影響", "leave"
        },
        {
            "ev_hc_street_chemist","地下街調藥狂人",
            "狹窄石梯下的油燈搖曳，戴著防毒面具的街頭工匠搖晃著橘色霓虹針筒：「試試城邦最新禁藥？」",
            "注射街頭興奮劑", "獲得事件卡【超頻注入】", "jax_card",
            "植入脈衝突變核", "獲得事件遺物【突變強化核】", "jax_mutagen",
            "接受牌組重組手術", "隨機將牌組中 2 張牌轉化為新牌", "jax_transform2"
        },
        {
            "ev_hc_bell_foundry","無聲鐘樓祭壇",
            "鐘樓頂層的霧氣中浮現數道純白幽影，他們低聲吟唱：「以三成生機換取虛無庇護，可願交易？」",
            "締結虛無誓約（最大生命 -30%）", "獲得 3 張事件卡【零知識幻影】", "ghost_accept",
            "換取幽靈令牌（失去 7 生命）", "獲得稀有藥水【幽靈瓶】（欄滿改獲 1 張零知識幻影）", "ghost_potion",
            "拒絕並下樓", "不受任何影響", "leave"
        },
        {
            "ev_hc_night_guild","赤月商會密室",
            "暗紅絲絨幕帳後走出數名披著黑斗篷的夜間商會成員：「捨棄凡俗打擊，融入赤月血脈吧。」",
            "加入赤月血盟（最大生命 -20%）", "將所有初始攻擊牌替換為事件卡【流量噬咬】", "vamp_accept",
            "購得一管血樣（失去 6 生命）", "獲得 1 張事件卡【流量噬咬】", "vamp_sample",
            "婉拒退出", "不受任何影響", "leave"
        },
        {
            "ev_hc_forbidden_vault","王室禁書庫",
            "鐵柵深處鎖著兩冊散發暗紅微光的王室禁典，翻閱書頁的代價是以鮮血為墨。",
            "研讀《重播律法》（失去 14 生命）", "獲得事件遺物【死靈重播典】", "tome_necro",
            "摘錄《秘典要義》（失去 9 生命）", "獲得事件遺物【秘典索引】", "tome_ench",
            "鎖上鐵門離開", "不受任何影響", "leave"
        },
        {
            "ev_hc_plaza_statue","廣場英雄石像",
            "風化的英雄雕像矗立在暮色中，石劍劍柄閃耀微光，底座則堆滿祭拜用的加速捲軸。",
            "拔出石像殘刃（失去 7 生命）", "獲得事件卡【儀式密刃】", "stone_dagger",
            "取走加速捲軸", "獲得無色卡【疾速透支】+ 25 金幣", "get_rc4",
            "向英雄致敬（花費 30 金幣）", "隨機升級至多 2 張卡牌", "upgrade_2"
        },
        {
            "ev_hc_moss_cellar","古酒窖螢光菌",
            "老城酒窖的橡木桶間滋長著散發紫藍微光的奇異菌核，散發出微甜的發酵酒香。",
            "採摘抗性菌核（失去 10 生命）", "獲得事件遺物【異常抗性菌核】", "mush_stomp",
            "品嚐甘甜酒糟", "回復 28% 最大生命", "hc_cellar_drink",
            "最大生命強化（最大生命 +5）", "最大生命 +5", "bf_maxhp"
        }
    };
}

std::vector<Potion> buildPotions() {
    return {
        // 普通藥水 Common (6 種 — 商店 50 金幣)
        {"pot_fire","火焰藥劑","common","enemy","flask","#ef4444","#fbbf24",false,50,
         "對單一敵人造成 18 點傷害。"},
        {"pot_block","鐵壁藥劑","common","self","round","#0284c7","#7dd3fc",false,50,
         "獲得 12 點格擋。"},
        {"pot_swift","疾行藥劑","common","self","tall","#14b8a6","#99f6e4",false,50,
         "抽 3 張牌。"},
        {"pot_energy","充能藥劑","common","self","diamond","#eab308","#fef08a",false,50,
         "獲得 2 點能量。"},
        {"pot_weak","致弱藥劑","common","enemy","flask","#9333ea","#e9d5ff",false,50,
         "給予單一敵人 3 層虛弱。"},
        {"pot_vuln","破防藥劑","common","enemy","flask","#ea580c","#fed7aa",false,50,
         "給予單一敵人 3 層易傷。"},
        // 罕見藥水 Uncommon (5 種 — 商店 75 金幣)
        {"pot_explosive","爆裂藥劑","uncommon","all_enemies","round","#dc2626","#fdba74",false,75,
         "對所有敵人造成 10 點傷害。"},
        {"pot_strength","狂力藥劑","uncommon","self","tall","#b91c1c","#fca5a5",false,75,
         "本場戰鬥力量 +2（每段攻擊傷害 +2）。"},
        {"pot_regen","修復藥劑","uncommon","self","bottle","#16a34a","#86efac",true,75,
         "立即回復 15% 最大生命（戰鬥內外皆可使用）。"},
        {"pot_cleanse","淨化藥劑","uncommon","self","round","#38bdf8","#e0f2fe",false,75,
         "消除手牌所有狀態牌，獲得 1 層人工製品與 6 點格擋。"},
        {"pot_memory","記憶藥劑","uncommon","self","tall","#6366f1","#c7d2fe",false,75,
         "抽 2 張牌，並使手牌中 1 張隨機可用牌本回合費用變為 0。"},
        // 稀有藥水 Rare (6 種 — 商店 100 金幣)
        {"pot_fairy","精靈瓶","rare","passive","bottle","#ec4899","#fbcfe8",false,100,
         "被動：當你即將陣亡時自動觸發，免死並回復 30% 最大生命（不可主動飲用）。"},
        {"pot_blessing","鍛造藥劑","rare","self","diamond","#f59e0b","#fef3c7",false,100,
         "本場戰鬥升級目前所有手牌。"},
        {"pot_overclock","超頻藥劑","rare","self","diamond","#0ea5e9","#fde047",false,100,
         "獲得 2 點能量、抽 2 張牌，且本回合下張攻擊傷害 +6。"},
        {"pot_aegis","聖光藥劑","rare","self","bottle","#d97706","#fef08a",false,100,
         "獲得 15 點格擋、1 層人工製品，且本場戰鬥力量 +2。"},
        {"pot_ghost","幽靈瓶","rare","self","bottle","#94a3b8","#f8fafc",false,100,
         "獲得 1 層無實體（本回合受到的所有傷害降為 1）。"},
        {"pot_artifact","古代藥劑","rare","self","flask","#d97706","#fef08a",false,100,
         "獲得 1 層人工製品（抵禦接下來 1 次負面狀態）並抽 1 張牌。"}
    };
}

std::string serializeGameData() {
    auto heroes  = buildHeroes();
    auto cards   = buildCards();
    auto relics  = buildRelics();
    auto potions = buildPotions();
    auto enemies = buildEnemies();
    auto events  = buildEvents();

    std::ostringstream js;
    js << "const GAME_DATA = {\n  heroes: {\n";
    for (size_t i = 0; i < heroes.size(); ++i) {
        const auto& h = heroes[i];
        js << "    \"" << h.id << "\":{"
           << "\"id\":\"" << h.id << "\",\"name\":\"" << jsonEscape(h.name) << "\","
           << "\"title\":\"" << jsonEscape(h.title) << "\",\"color\":\"" << h.color << "\","
           << "\"accent\":\"" << h.accent << "\",\"bgGrad\":\"" << jsonEscape(h.bgGrad) << "\","
           << "\"maxHp\":" << h.maxHp << ",\"gold\":" << h.gold << ",\"energy\":" << h.energy << ","
           << "\"totalRounds\":" << h.totalRounds << ",\"mapFloors\":" << h.mapFloors << ","
           << "\"roundsPerFloor\":" << h.roundsPerFloor << ","
           << "\"descLine1\":\"" << jsonEscape(h.descLine1) << "\","
           << "\"descLine2\":\"" << jsonEscape(h.descLine2) << "\","
           << "\"relicId\":\"" << h.relicId << "\",\"starterDeck\":[";
        for (size_t k = 0; k < h.starterDeck.size(); ++k)
            js << "\"" << h.starterDeck[k] << "\"" << (k + 1 < h.starterDeck.size() ? "," : "");
        js << "]}" << (i + 1 < heroes.size() ? "," : "") << "\n";
    }
    js << "  },\n  cards: {\n";
    for (size_t i = 0; i < cards.size(); ++i) {
        const auto& c = cards[i];
        js << "    \"" << c.id << "\":{"
           << "\"id\":\"" << c.id << "\",\"name\":\"" << jsonEscape(c.name) << "\","
           << "\"hero\":\"" << c.hero << "\",\"type\":\"" << c.type << "\",\"rarity\":\"" << c.rarity << "\",\"art\":\"" << c.art << "\","
           << "\"cost\":" << c.cost << ",\"damage\":" << c.damage << ",\"hits\":" << c.hits << ","
           << "\"block\":" << c.block << ",\"draw\":" << c.draw << ",\"energyGain\":" << c.energyGain << ","
           << "\"vuln\":" << c.vuln << ",\"weak\":" << c.weak << ","
           << "\"aoe\":" << (c.aoe ? "true" : "false") << ",\"exhaust\":" << (c.exhaust ? "true" : "false") << ","
           << "\"ethereal\":" << (c.ethereal ? "true" : "false") << ","
           << "\"eternal\":" << (c.eternal ? "true" : "false") << ","
           << (c.innate ? "\"innate\":true," : "")
           << (c.retain ? "\"retain\":true," : "")
           << (c.poison > 0 ? "\"poison\":" + std::to_string(c.poison) + "," : "")
           << "\"special\":\"" << c.special << "\",\"desc\":\"" << jsonEscape(c.desc) << "\"}"
           << (i + 1 < cards.size() ? "," : "") << "\n";
    }
    js << "  },\n  relics: {\n";
    for (size_t i = 0; i < relics.size(); ++i) {
        const auto& r = relics[i];
        js << "    \"" << r.id << "\":{"
           << "\"id\":\"" << r.id << "\",\"name\":\"" << jsonEscape(r.name) << "\","
           << "\"rarity\":\"" << r.rarity << "\","
           << "\"icon\":\"" << jsonEscape(r.icon) << "\",\"desc\":\"" << jsonEscape(r.desc) << "\","
           << "\"price\":" << r.price << "}" << (i + 1 < relics.size() ? "," : "") << "\n";
    }
    js << "  },\n  potions: {\n";
    for (size_t i = 0; i < potions.size(); ++i) {
        const auto& p = potions[i];
        js << "    \"" << p.id << "\":{"
           << "\"id\":\"" << p.id << "\",\"name\":\"" << jsonEscape(p.name) << "\","
           << "\"rarity\":\"" << p.rarity << "\",\"target\":\"" << p.target << "\","
           << "\"shape\":\"" << p.shape << "\",\"color1\":\"" << p.color1 << "\",\"color2\":\"" << p.color2 << "\","
           << "\"outOfCombat\":" << (p.outOfCombat ? "true" : "false") << ",\"price\":" << p.price << ","
           << "\"desc\":\"" << jsonEscape(p.desc) << "\"}" << (i + 1 < potions.size() ? "," : "") << "\n";
    }
    js << "  },\n  enemies: [\n";
    for (size_t i = 0; i < enemies.size(); ++i) {
        const auto& e = enemies[i];
        js << "    {\"id\":\"" << e.id << "\",\"name\":\"" << jsonEscape(e.name) << "\","
           << "\"tier\":\"" << e.tier << "\",\"art\":\"" << e.art << "\","
           << "\"baseHp\":" << e.baseHp << ",\"baseAtk\":" << e.baseAtk << ",\"baseBlk\":" << e.baseBlk << ","
           << "\"behavior\":\"" << e.behavior << "\",\"initArtifact\":" << e.initArtifact << "}" << (i + 1 < enemies.size() ? "," : "") << "\n";
    }
    js << "  ],\n  events: [\n";
    for (size_t i = 0; i < events.size(); ++i) {
        const auto& ev = events[i];
        js << "    {\"id\":\"" << ev.id << "\",\"title\":\"" << jsonEscape(ev.title) << "\","
           << "\"story\":\"" << jsonEscape(ev.story) << "\",\"opts\":["
           << "{\"t\":\"" << jsonEscape(ev.opt1Text) << "\",\"s\":\"" << jsonEscape(ev.opt1Sub) << "\",\"a\":\"" << ev.opt1Act << "\"},"
           << "{\"t\":\"" << jsonEscape(ev.opt2Text) << "\",\"s\":\"" << jsonEscape(ev.opt2Sub) << "\",\"a\":\"" << ev.opt2Act << "\"},"
           << "{\"t\":\"" << jsonEscape(ev.opt3Text) << "\",\"s\":\"" << jsonEscape(ev.opt3Sub) << "\",\"a\":\"" << ev.opt3Act << "\"}]}"
           << (i + 1 < events.size() ? "," : "") << "\n";
    }
    js << "  ]\n};\n";
    return js.str();
}

void writeCSS(std::ofstream& out) {
    out << R"CSS(
:root {
  --card-w: 146px;
  --card-h: 204px;
  --art-h: 74px;
  --stage-bottom: 236px;
  --app-h: 100dvh;
  --safe-t: env(safe-area-inset-top, 0px);
  --safe-b: env(safe-area-inset-bottom, 0px);
  --safe-l: env(safe-area-inset-left, 0px);
  --safe-r: env(safe-area-inset-right, 0px);
  --sts-serif: "Noto Serif TC", "Songti TC", "PMingLiU", Georgia, "Microsoft JhengHei", serif;
  --sts-sans: "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif;
  --sts-bg: #110f0d;
  --sts-panel-top: #292520;
  --sts-panel-bot: #1a1714;
  --sts-slate-top: #2c353a;
  --sts-slate-bot: #1c2226;
  --sts-brass: #8c7348;
  --sts-brass-hi: #d8b566;
  --sts-ivory: #efe5d2;
  --sts-muted: #b5a892;
}
* { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
html, body {
  width: 100%; height: 100%; height: var(--app-h, 100dvh); overflow: hidden;
  font-family: var(--sts-sans);
  background: var(--sts-bg); color: var(--sts-ivory); user-select: none; -webkit-user-select: none;
  touch-action: manipulation; overscroll-behavior: none;
  -webkit-text-size-adjust: 100%; -webkit-touch-callout: none;
}
button { touch-action: manipulation; font-family: inherit; }

/* ==================== 頂部遊戲狀態列（原版鍛鐵橫條） ==================== */
#sts-topbar {
  display: none; position: fixed; top: 0; left: 0; right: 0; height: 46px; z-index: 60;
  background: linear-gradient(180deg, #353e42 0%, #242b2e 58%, #1a1f22 100%);
  border-bottom: 2px solid #0e1112;
  box-shadow: inset 0 -1px 0 rgba(216, 181, 102, 0.24), 0 4px 14px rgba(0,0,0,0.72);
  padding: 0 16px; align-items: center; justify-content: space-between;
}
#sts-topbar.show { display: flex; }
.tb-left, .tb-center, .tb-right { display: flex; align-items: center; gap: 16px; }
.tb-stat { display: flex; align-items: center; gap: 6px; font-weight: 700; font-size: 0.95rem; color: var(--sts-ivory); text-shadow: 0 2px 3px #000; white-space: nowrap; }
.tb-hp { color: #e26d6d; }
.tb-gold { color: #e4be63; }
.tb-asc {
  color: #f3c4b8; background: linear-gradient(180deg, #6e2323 0%, #441313 100%);
  border: 1.5px solid #b57b5c; border-radius: 5px;
  padding: 2px 9px; font-size: 0.8rem; font-weight: 900; font-family: var(--sts-serif);
  cursor: help; box-shadow: inset 0 1px 0 rgba(255,235,205,0.18), 0 2px 6px rgba(0,0,0,0.65);
}
.tb-saved {
  color: #d8b566; font-size: 0.88rem; font-weight: 700; font-family: var(--sts-serif); opacity: 0;
  transition: opacity 0.3s ease; text-shadow: 0 1px 3px #000;
}
.tb-saved.show { opacity: 1; }
.tb-icon-btn {
  background: transparent; border: 1px solid transparent; color: var(--sts-ivory); cursor: pointer;
  display: flex; align-items: center; gap: 5px; font-size: 1.05rem; font-weight: 700;
  padding: 4px 8px; border-radius: 5px; transition: transform 0.14s ease, background-color 0.14s ease, border-color 0.14s ease;
  text-shadow: 0 2px 3px #000; position: relative;
}
.tb-icon-btn:hover { background: rgba(216, 181, 102, 0.14); border-color: rgba(216, 181, 102, 0.36); transform: scale3d(1.07, 1.07, 1); }
.tb-deck-count {
  position: absolute; bottom: 0; right: 2px; font-size: 0.72rem; font-weight: 900;
  background: #1b1815; color: #f6e8c8; padding: 0 4px; border-radius: 4px; border: 1px solid #8c7348;
}
@keyframes deckBtnPulse {
  0%   { transform: scale3d(1, 1, 1); }
  42%  { transform: scale3d(1.3, 1.3, 1); box-shadow: 0 0 12px rgba(216,181,102,0.85); }
  100% { transform: scale3d(1, 1, 1); }
}
.tb-icon-btn.deck-pulse { animation: deckBtnPulse 0.32s cubic-bezier(0.22, 1, 0.36, 1); }
.card-fly-to-deck {
  position: fixed; left: 0; top: 0; z-index: 165; pointer-events: none;
  transform-origin: center center; will-change: transform, opacity;
}
.card-fly-to-deck .sts-card {
  margin: 0 !important;
  box-shadow: 0 0 18px rgba(216, 181, 102, 0.78), 0 10px 24px rgba(0,0,0,0.9) !important;
}
.card-upgrade-fx-overlay {
  position: fixed; inset: 0; z-index: 162; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 14px;
  background: rgba(10, 8, 7, 0.78); cursor: pointer;
  animation: upgOverlayIn 0.18s ease-out;
}
@keyframes upgOverlayIn { from { opacity: 0; } to { opacity: 1; } }
.upg-fx-title {
  font-size: clamp(1.08rem, 2.8vw, 1.52rem); font-weight: 900; color: #e8c76e;
  font-family: var(--sts-serif); letter-spacing: 2.5px; text-shadow: 0 2px 10px #000;
}
.upg-fx-row {
  display: flex; align-items: center; justify-content: center; gap: clamp(14px, 3vw, 28px); flex-wrap: wrap;
}
.upg-fx-slot { position: relative; }
.upg-fx-slot.striking { animation: upgCardForge 0.46s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
@keyframes upgCardForge {
  0%   { transform: scale3d(1, 1, 1) rotate(0deg); }
  38%  { transform: scale3d(1.18, 1.18, 1) rotate(-4deg); }
  65%  { transform: scale3d(0.95, 0.95, 1) rotate(2deg); }
  100% { transform: scale3d(1.08, 1.08, 1) rotate(0deg); }
}
.upg-fx-burst {
  position: absolute; left: 50%; top: 50%; width: 170px; height: 170px;
  margin-left: -85px; margin-top: -85px; border-radius: 50%; pointer-events: none;
  background: radial-gradient(circle, rgba(247,225,152,0.92) 0%, rgba(212,163,68,0.45) 38%, transparent 72%);
  animation: upgBurstRing 0.48s ease-out forwards;
}
@keyframes upgBurstRing {
  0%   { opacity: 0.95; transform: scale3d(0.25, 0.25, 1); }
  100% { opacity: 0; transform: scale3d(1.65, 1.65, 1); }
}
.upg-fx-hint { font-size: 0.78rem; font-weight: 700; color: var(--sts-muted); opacity: 0.9; }

/* 頂部 3 格藥水欄位（鍛鐵藥水腰帶） */
.tb-potions {
  display: flex; align-items: center; gap: 5px;
  padding: 2px 7px; border-radius: 6px;
  background: rgba(16, 14, 12, 0.62); border: 1px solid rgba(140, 115, 72, 0.42);
  box-shadow: inset 0 2px 5px rgba(0,0,0,0.65);
}
.pot-slot {
  width: 30px; height: 30px; border-radius: 5px;
  display: inline-flex; align-items: center; justify-content: center;
  background: rgba(24, 21, 18, 0.7); border: 1.5px dashed rgba(154, 136, 105, 0.34);
  cursor: default; position: relative; transition: transform 0.14s ease, border-color 0.14s ease;
  padding: 0;
}
.pot-slot.filled { border-style: solid; cursor: grab; background: rgba(24, 21, 18, 0.9); touch-action: none; }
.pot-slot.filled:active { cursor: grabbing; }
.pot-slot.filled.pr-common { border-color: rgba(176, 168, 152, 0.65); }
.pot-slot.filled.pr-uncommon { border-color: rgba(105, 174, 194, 0.85); }
.pot-slot.filled.pr-rare { border-color: rgba(216, 181, 102, 0.92); }
.pot-slot.filled:hover { transform: scale3d(1.13, 1.13, 1); z-index: 5; }
.pot-slot.active-target { box-shadow: 0 0 0 2px #d8b566, 0 0 12px rgba(216,181,102,0.65); }
.pot-slot.dragging-source { opacity: 0.32; transform: scale3d(0.9, 0.9, 1); }
.pot-slot svg { width: 22px; height: 22px; pointer-events: none; }
.potion-drag-ghost {
  position: fixed; pointer-events: none; z-index: 90;
  transform: translate3d(-50%, -50%, 0) scale3d(1.06, 1.06, 1);
  display: flex; flex-direction: column; align-items: center; gap: 4px;
  will-change: transform;
}
.potion-drag-ghost .pdg-orb {
  width: 54px; height: 54px; border-radius: 50%;
  display: grid; place-items: center;
  background: radial-gradient(circle at 35% 30%, rgba(44,39,33,0.96), rgba(16,14,12,0.96));
  border: 2.5px solid #d8b566;
  box-shadow: 0 0 18px rgba(216,181,102,0.6), 0 10px 22px rgba(0,0,0,0.85);
}
.potion-drag-ghost .pdg-orb svg { width: 38px; height: 38px; }
.potion-drag-ghost .pdg-name {
  padding: 2px 9px; border-radius: 4px;
  background: rgba(22,19,16,0.95); border: 1px solid #8c7348;
  color: #f4e6c4; font-size: 0.74rem; font-weight: 800; white-space: nowrap;
  box-shadow: 0 3px 10px rgba(0,0,0,0.85);
}
.potion-drag-ghost.locked { transform: translate3d(-50%, -50%, 0) scale3d(1.2, 1.2, 1) rotate(-10deg); }
.potion-drag-ghost.locked .pdg-orb {
  border-color: #d95b5b;
  box-shadow: 0 0 22px rgba(204,58,58,0.82), 0 10px 24px rgba(0,0,0,0.9);
}
.potion-drag-ghost.ready { transform: translate3d(-50%, -50%, 0) scale3d(1.16, 1.16, 1); }
.potion-drag-ghost.ready .pdg-orb {
  border-color: #7cc47f;
  box-shadow: 0 0 20px rgba(102,184,108,0.75), 0 10px 24px rgba(0,0,0,0.9);
}

/* 藥水操作彈出選單（原版石板鐵框） */
#potion-menu {
  display: none; position: fixed; z-index: 94; width: 256px;
  background: linear-gradient(180deg, var(--sts-slate-top) 0%, var(--sts-slate-bot) 100%);
  border: 2px solid var(--sts-brass); border-radius: 7px; padding: 12px 14px;
  box-shadow: inset 0 0 0 1px rgba(239, 224, 188, 0.14), 0 14px 36px rgba(0,0,0,0.92);
}
#potion-menu.show { display: block; animation: stsPopIn 0.16s cubic-bezier(0.22, 1, 0.36, 1); }
.pm-head { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
.pm-ico { width: 34px; height: 34px; flex-shrink: 0; display: grid; place-items: center; }
.pm-ico svg { width: 32px; height: 32px; }
.pm-title { font-size: 0.98rem; font-weight: 900; color: #e8c76e; font-family: var(--sts-serif); }
.pm-desc { font-size: 0.82rem; color: var(--sts-ivory); line-height: 1.48; margin-bottom: 10px; }
.pm-btns { display: flex; gap: 8px; }
.pm-btns .action-btn { flex: 1; padding: 6px 10px; font-size: 0.84rem; }

/* 投擲藥水目標提示條 */
#potion-target-banner {
  display: none; position: fixed; top: 56px; left: 50%; transform: translateX(-50%);
  z-index: 86; padding: 8px 18px; border-radius: 6px;
  background: linear-gradient(180deg, #4f1c1c, #2b0d0d);
  border: 2px solid #c9866b; color: #f7e6df;
  font-size: 0.9rem; font-weight: 800; font-family: var(--sts-serif); cursor: pointer;
  box-shadow: 0 8px 24px rgba(0,0,0,0.88);
}
#potion-target-banner.show { display: flex; align-items: center; gap: 8px; }
.enemy-unit.potion-targetable {
  cursor: crosshair;
  box-shadow: 0 0 0 2.5px #d4625a, 0 0 18px rgba(196, 62, 54, 0.45);
  background: rgba(180, 48, 42, 0.12);
}
.enemy-unit.potion-targetable:hover { transform: scale3d(1.05, 1.05, 1); box-shadow: 0 0 0 3px #e8c76e, 0 0 22px rgba(216,181,102,0.55); }

/* 藥水商店與藥水百科 */
.shop-potions-shelf {
  display: flex; gap: 10px; flex-wrap: wrap; justify-content: center;
  margin: 10px 0 4px; padding-top: 10px; border-top: 1px solid rgba(140, 115, 72, 0.35);
}
.shop-potion-card {
  display: flex; align-items: center; gap: 10px;
  background: rgba(25, 22, 19, 0.9); border: 1.5px solid #594c38; border-radius: 6px;
  padding: 8px 12px; min-width: 245px; max-width: 315px; flex: 1;
}
.shop-potion-ico { width: 34px; height: 34px; flex-shrink: 0; display: grid; place-items: center; }
.shop-potion-ico svg { width: 32px; height: 32px; }
.pot-rar-tag {
  display: inline-block; font-size: 0.7rem; font-weight: 800; padding: 1px 6px;
  border-radius: 4px; margin-left: 6px; vertical-align: middle;
}
.pt-common { background: rgba(142,135,122,0.22); color: #e2d9c8; border: 1px solid #8c8475; }
.pt-uncommon { background: rgba(65,134,158,0.24); color: #a8d8e6; border: 1px solid #63a2b8; }
.pt-rare { background: rgba(196,154,66,0.22); color: #edd182; border: 1px solid #c9a34c; }
.pot-seen-tag {
  font-size: 0.68rem; font-weight: 800; color: #82c985; margin-left: 6px;
}

/* 遺物列（純淨浮動圖示，無每幀 drop-shadow 負擔） */
#sts-relic-bar {
  display: none; position: fixed; top: 52px; left: 16px; z-index: 55;
  gap: 10px; align-items: center; flex-wrap: wrap; max-width: 72vw;
}
#sts-relic-bar.show { display: flex; }
.relic-icon {
  width: 34px; height: 34px;
  background: transparent; border: none;
  display: grid; place-items: center;
  font-size: 1.55rem; cursor: help; position: relative;
  text-shadow: 0 2px 5px rgba(0,0,0,0.92);
  transition: transform 0.14s ease;
}
.relic-icon:hover {
  transform: scale3d(1.2, 1.2, 1);
  z-index: 80;
}
.relic-counter {
  position: absolute; bottom: -3px; right: -5px;
  color: #edd282; font-size: 0.76rem; font-weight: 900;
  text-shadow: 0 1px 3px #000, -1px -1px 0 #14110e, 1px 1px 0 #14110e;
}
.relic-tooltip {
  display: none; position: absolute; top: 40px; left: 0; width: 238px;
  background: linear-gradient(180deg, var(--sts-slate-top) 0%, var(--sts-slate-bot) 100%);
  border: 1.5px solid var(--sts-brass); border-radius: 6px;
  padding: 9px 11px; font-size: 0.8rem; line-height: 1.48; color: var(--sts-ivory);
  box-shadow: inset 0 0 0 1px rgba(239,224,188,0.12), 0 10px 24px rgba(0,0,0,0.88);
  pointer-events: none; text-shadow: none;
}
.relic-icon:hover .relic-tooltip { display: block; }

/* ==================== 絲帶按鈕（原版蠟封深紅 / 鍛鐵青銅絲帶） ==================== */
.ribbon-btn {
  position: fixed; bottom: 32px; z-index: 50;
  padding: 11px 44px; font-size: 1.15rem; font-weight: 900; letter-spacing: 3px;
  font-family: var(--sts-serif);
  color: #f6e7c4; border: 2px solid #c9a456; cursor: pointer;
  text-shadow: 0 2px 4px #000;
  box-shadow: inset 0 1px 0 rgba(255,244,214,0.28), 0 6px 18px rgba(0,0,0,0.78);
  transition: transform 0.14s ease, border-color 0.14s ease;
}
.ribbon-btn:hover { border-color: #f0d78c; transform: scale3d(1.04, 1.04, 1); }
.ribbon-left {
  left: 0; border-left: none;
  background: linear-gradient(180deg, #872626 0%, #5e1717 65%, #461010 100%);
  border-radius: 0 22px 22px 0;
}
.ribbon-right {
  right: 0; border-right: none;
  background: linear-gradient(180deg, #2b5b66 0%, #1c3f48 65%, #132c33 100%);
  border-radius: 22px 0 0 22px;
}

/* ==================== 60FPS GPU 過場與畫面容器 ==================== */
.screen {
  display: none; width: 100vw; height: 100vh; height: var(--app-h, 100dvh);
  position: relative; overflow: hidden; contain: layout style;
}
.screen.active { display: block; animation: stsScreenFade 0.2s cubic-bezier(0.22, 1, 0.36, 1); }
body.fast-mode .screen.active { animation-duration: 0.11s; }
@keyframes stsScreenFade {
  from { opacity: 0; }
  to   { opacity: 1; }
}
@keyframes stsPopIn {
  from { opacity: 0; transform: translate3d(0, 10px, 0) scale3d(0.97, 0.97, 1); }
  to   { opacity: 1; transform: translate3d(0, 0, 0) scale3d(1, 1, 1); }
}

/* 全螢幕浮動按鈕（主頁與選角）＆ 手機橫屏全螢幕引導提示條 */
#btn-fs-float {
  position: fixed; top: 10px; right: max(12px, var(--safe-r)); z-index: 64;
  padding: 6px 13px; border-radius: 5px; cursor: pointer;
  background: linear-gradient(180deg, #2d2822 0%, #1b1814 100%);
  border: 1.5px solid var(--sts-brass); color: #f0dfb6;
  font-size: 0.82rem; font-weight: 800; font-family: var(--sts-serif); letter-spacing: 0.8px;
  box-shadow: 0 4px 14px rgba(0,0,0,0.75); transition: transform 0.14s ease, border-color 0.14s ease;
}
#btn-fs-float:hover { transform: scale3d(1.05, 1.05, 1); border-color: var(--sts-brass-hi); }
#btn-fs-float.hide { display: none; }
#fs-mobile-banner {
  display: none; position: fixed; top: 6px; left: 50%; transform: translateX(-50%);
  z-index: 98; align-items: center; gap: 8px;
  padding: 5px 12px; border-radius: 6px; max-width: 92vw;
  background: linear-gradient(180deg, #284b54, #182f36);
  border: 1.5px solid #c9a456; color: #f2e8d2; font-size: 0.76rem; font-weight: 800;
  box-shadow: 0 6px 20px rgba(0,0,0,0.88); white-space: nowrap; cursor: pointer;
}
#fs-mobile-banner.show { display: flex; }
.fs-banner-x {
  background: rgba(20,17,14,0.75); border: 1px solid rgba(180,152,102,0.5); color: #d8ccb4;
  width: 20px; height: 20px; border-radius: 4px; font-size: 0.72rem; cursor: pointer;
  display: grid; place-items: center; flex-shrink: 0;
}
#fs-toast {
  display: none; position: fixed; bottom: calc(18px + var(--safe-b)); left: 50%; transform: translateX(-50%);
  z-index: 99; padding: 8px 16px; border-radius: 6px; max-width: 90vw; text-align: center;
  background: linear-gradient(180deg, #2a2520, #191613); border: 1.5px solid var(--sts-brass-hi); color: #f5e7c4;
  font-size: 0.82rem; font-weight: 800; box-shadow: 0 8px 24px rgba(0,0,0,0.9);
}
#fs-toast.show { display: block; }

/* ==================== 1. 角色選擇畫面（古石碑祭壇氛圍） ==================== */
#scr-select {
  background: radial-gradient(ellipse at 50% 34%, #26211d 0%, #161311 58%, #0a0908 100%);
  transition: background 0.3s ease;
}
.spire-bg-art { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.select-watermark {
  position: absolute; top: 18%; left: 50%; transform: translateX(-50%);
  font-size: clamp(2.8rem, 6vw, 4.8rem); font-weight: 900; letter-spacing: 6px;
  font-family: var(--sts-serif);
  color: rgba(209, 174, 102, 0.12); text-align: center; line-height: 1.06;
  text-shadow: 0 4px 24px rgba(0,0,0,0.85); pointer-events: none;
}
.select-prompt {
  position: absolute; bottom: 210px; left: 50%; transform: translateX(-50%);
  font-size: 1.45rem; font-weight: 900; color: #f0e3c6; font-family: var(--sts-serif);
  text-shadow: 0 2px 10px #000; letter-spacing: 3px;
}
/* 繼續存檔按鈕 (若存在本地存檔) */
#continue-save-wrap {
  display: none; position: fixed; top: 24px; right: 26px; z-index: 45;
}
#continue-save-wrap.show { display: block; }
.continue-btn {
  padding: 10px 22px; border-radius: 6px; cursor: pointer;
  background: linear-gradient(180deg, #2b5a65, #1a3a42);
  border: 2px solid #c9a456; color: #f6e7c4; font-weight: 900; font-size: 0.96rem; font-family: var(--sts-serif);
  box-shadow: 0 6px 20px rgba(0,0,0,0.78); transition: transform 0.14s ease, border-color 0.14s ease;
}
.continue-btn:hover { transform: scale3d(1.04, 1.04, 1); border-color: #f0d78c; }

#select-portrait {
  position: absolute; right: 4%; bottom: 0; width: min(46vw, 560px); height: 88vh;
  display: flex; align-items: flex-end; justify-content: center;
  opacity: 0; transform: translate3d(26px, 0, 0); transition: opacity 0.28s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1); pointer-events: none;
}
#select-portrait.show { opacity: 1; transform: translate3d(0, 0, 0); }

#select-info {
  position: absolute; left: 7%; top: 22%; max-width: 430px; z-index: 20;
  opacity: 0; transform: translate3d(-18px, 0, 0); transition: opacity 0.24s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1); pointer-events: none;
}
#select-info.show { opacity: 1; transform: translate3d(0, 0, 0); pointer-events: auto; }
#sel-name { font-size: 2.8rem; font-weight: 900; color: #e8c76e; font-family: var(--sts-serif); letter-spacing: 2px; text-shadow: 0 3px 12px #000; margin-bottom: 10px; }
.sel-stats { display: flex; gap: 20px; font-size: 1.05rem; font-weight: 700; margin-bottom: 16px; text-shadow: 0 2px 6px #000; }
.sel-desc { font-size: 1rem; line-height: 1.72; color: #e6dac4; text-shadow: 0 2px 6px #000; margin-bottom: 18px; }
.sel-relic-box { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; }
.sel-relic-icon {
  width: 44px; height: 44px; background: transparent; border: none;
  display: grid; place-items: center; font-size: 2rem; flex-shrink: 0;
  text-shadow: 0 3px 8px rgba(0,0,0,0.9);
}
.sel-relic-name { color: #e8c76e; font-weight: 900; font-size: 1.02rem; font-family: var(--sts-serif); text-shadow: 0 1px 4px #000; }
.sel-relic-desc { color: #cfc2aa; font-size: 0.9rem; text-shadow: 0 1px 4px #000; }
.sel-asc-row {
  margin-top: 10px; padding: 9px 13px; border-radius: 6px;
  background: linear-gradient(180deg, rgba(35, 31, 27, 0.9), rgba(20, 18, 15, 0.94));
  border: 1.5px solid #6b5b42;
  box-shadow: inset 0 0 0 1px rgba(235, 215, 170, 0.1), 0 6px 18px rgba(0,0,0,0.72);
  display: flex; flex-direction: column; gap: 5px;
}
.sel-asc-row.active {
  background: linear-gradient(180deg, rgba(72, 22, 20, 0.86), rgba(38, 12, 11, 0.92));
  border-color: #c25b4e;
}
.sel-asc-row.dread-active {
  background: linear-gradient(180deg, rgba(56, 20, 62, 0.88), rgba(28, 10, 34, 0.94));
  border-color: #b478c9;
  box-shadow: inset 0 0 14px rgba(156, 40, 74, 0.28), 0 6px 20px rgba(0,0,0,0.8);
}
.sel-dread-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
  margin-top: 4px; padding-top: 6px; border-top: 1px solid rgba(180, 120, 201, 0.32);
}
.sel-dread-toggle {
  display: inline-flex; align-items: center; gap: 7px; cursor: pointer;
  font-size: 0.88rem; font-weight: 900; color: #e8c7f2; font-family: var(--sts-serif);
}
.sel-dread-toggle input { width: 16px; height: 16px; accent-color: #a864c4; cursor: pointer; }
.sel-dread-tag {
  font-size: 0.72rem; font-weight: 800; padding: 2px 8px; border-radius: 4px;
  background: rgba(98, 36, 122, 0.55); border: 1px solid #b478c9; color: #f0daf7;
}
.tb-dread-badge {
  background: linear-gradient(180deg, #5d2375, #7d1936) !important;
  border-color: #d69ce8 !important; color: #f7e4fc !important;
}
.sel-asc-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.sel-asc-toggle {
  display: inline-flex; align-items: center; gap: 7px; cursor: pointer;
  font-size: 0.9rem; font-weight: 900; color: #e8c76e; font-family: var(--sts-serif);
}
.sel-asc-toggle input { width: 16px; height: 16px; accent-color: #b5453c; cursor: pointer; }
.sel-asc-step { display: inline-flex; align-items: center; gap: 5px; }
.sel-asc-btn {
  width: 24px; height: 24px; border-radius: 4px; border: 1.5px solid #7a6849;
  background: #24201b; color: #f2e6cf; font-weight: 900; font-size: 0.9rem;
  cursor: pointer; display: grid; place-items: center; padding: 0;
}
.sel-asc-btn:hover:not(:disabled) { border-color: #e8c76e; color: #e8c76e; }
.sel-asc-btn:disabled { opacity: 0.38; cursor: not-allowed; }
.sel-asc-lvl { font-size: 0.86rem; font-weight: 900; color: #e69d92; min-width: 44px; text-align: center; }
.sel-asc-desc { font-size: 0.78rem; color: #cfc2aa; line-height: 1.4; }
.sel-asc-list {
  display: flex; flex-direction: column; gap: 3px;
  max-height: 118px; overflow-y: auto; padding-right: 4px; touch-action: pan-y;
}
.sel-asc-item { font-size: 0.75rem; color: #cfc2aa; line-height: 1.38; }
.sel-asc-item.cur { color: #f0d788; font-weight: 800; }
.sel-asc-item strong { color: #e89d92; }
.sel-asc-locked { font-size: 0.8rem; color: #a89b84; font-weight: 700; }

.stone-row {
  position: absolute; bottom: 88px; left: 50%; transform: translateX(-50%);
  display: flex; gap: 24px; z-index: 30;
}
.stone-btn {
  width: 96px; height: 96px; cursor: pointer; position: relative;
  background: linear-gradient(155deg, #aba394 0%, #7d7567 52%, #524c42 100%);
  border: 4px solid #3d372e; border-radius: 8px;
  box-shadow: inset 0 2px 5px rgba(255,248,230,0.38), inset 0 -4px 8px rgba(0,0,0,0.58), 0 8px 18px rgba(0,0,0,0.82);
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}
.stone-btn:hover { transform: translate3d(0, -5px, 0) scale3d(1.05, 1.05, 1); border-color: #b5975c; }
.stone-btn.selected {
  border-color: #e8c76e;
  box-shadow: 0 0 22px rgba(216, 181, 102, 0.72), inset 0 0 10px rgba(246, 224, 152, 0.52);
  transform: translate3d(0, -4px, 0) scale3d(1.06, 1.06, 1);
}
.stone-label { font-size: 0.78rem; font-weight: 900; color: #1c1814; font-family: var(--sts-serif); letter-spacing: 0.6px; }

/* ==================== 地城共用地景（深邃尖塔石窟） ==================== */
.dungeon-scene {
  width: 100%; height: 100%; position: relative; overflow: hidden;
  background: #0e0b0a;
}
.dungeon-bg-svg {
  position: absolute; inset: 0; width: 100%; height: 100%;
  pointer-events: none; z-index: 0;
}
.dungeon-pillars {
  position: absolute; inset: 0; pointer-events: none; z-index: 1;
  background: radial-gradient(ellipse at 50% 42%, transparent 45%, rgba(6, 5, 4, 0.74) 100%);
}
.dungeon-floor {
  position: absolute; left: 0; right: 0; bottom: 0; height: 22%;
  background: linear-gradient(180deg, transparent 0%, rgba(8, 7, 6, 0.78) 100%);
  pointer-events: none; z-index: 1;
}

/* ==================== 2. 初始祝福畫面 ==================== */
#neow-hero { position: absolute; left: 17%; bottom: 32%; width: 140px; height: 170px; z-index: 10; }
#neow-whale { position: absolute; right: -2%; bottom: 16%; width: min(46vw, 520px); height: auto; z-index: 10; animation: whaleFloat 4s ease-in-out infinite; }
@keyframes whaleFloat { 0%,100%{transform:translate3d(0,0,0);} 50%{transform:translate3d(0,-7px,0);} }

.speech-bubble {
  position: absolute; left: 48%; bottom: 42%; transform: translateX(-50%);
  min-width: 190px; padding: 22px 34px; border-radius: 50% 50% 48% 48% / 55% 55% 45% 45%;
  background: #e6decb; color: #241f1a; font-size: 1.32rem; font-weight: 900; font-family: var(--sts-serif);
  text-align: center; box-shadow: 0 8px 24px rgba(0,0,0,0.62); z-index: 20;
}
.speech-bubble::after {
  content: ''; position: absolute; right: 26px; bottom: -18px;
  border-width: 22px 14px 0 18px; border-style: solid;
  border-color: #e6decb transparent transparent transparent;
  transform: rotate(-18deg);
}
.neow-choices {
  position: absolute; left: 8%; bottom: 5%; width: min(560px, 84vw);
  display: flex; flex-direction: column; gap: 9px; z-index: 30;
}
.sts-choice-bar {
  width: 100%; text-align: left; padding: 12px 18px;
  background: linear-gradient(90deg, #1f333a 0%, #29444e 68%, #1a2c32 100%);
  border: 2px solid #59727a; border-left: 4px solid #bfa26a; border-radius: 5px;
  color: #f0e6d2; font-size: 0.96rem; font-weight: 700; cursor: pointer;
  box-shadow: 0 4px 12px rgba(0,0,0,0.68), inset 0 1px 0 rgba(255,244,218,0.1);
  transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease;
}
.sts-choice-bar:hover:not(:disabled) {
  background: linear-gradient(90deg, #2a454f, #355a66, #243e47);
  border-color: #d8b566; border-left-color: #f0d78c; transform: translate3d(4px, 0, 0);
}
.sts-choice-bar:disabled, .sts-choice-bar.is-unavailable { opacity: 0.55; cursor: not-allowed; }
.sts-choice-bar.is-unavailable:hover { transform: none; border-color: #59727a; border-left-color: #bfa26a; }
.txt-good { color: #8ad692; }
.txt-bad { color: #e8908a; }

/* 章節過場與塔頂演出 */
#act-intro {
  position: fixed; inset: 0; z-index: 110; display: none; place-items: center;
  overflow: hidden; color: #fef3c7;
  background: radial-gradient(ellipse at 50% 68%, #363158 0%, #15162b 35%, #060810 77%);
}
#act-intro.show { display: grid; animation: actIntroFade 1.8s both; }
#act-intro.ending-act {
  color: #ffe4e6;
  background: radial-gradient(ellipse at 50% 68%, #511633 0%, #1d0e27 42%, #06060d 77%);
}
.act-intro-frame {
  width: min(80vw, 640px); padding: clamp(18px, 5vh, 52px) 14px; text-align: center;
  border-block: 1px solid currentColor; background: linear-gradient(90deg, transparent, #080815b0, transparent);
  animation: actTitleArrival 1.45s both;
}
.act-intro-frame p { margin: 0 0 8px; font-size: clamp(.8rem, 1.8vw, 1.05rem); letter-spacing: .24em; }
.act-intro-frame h2 {
  margin: 0; font-size: clamp(2.2rem, 8vmin, 4.7rem); font-family: "Noto Serif TC", "Microsoft JhengHei", serif;
  font-weight: 900; letter-spacing: .14em; text-shadow: 0 0 30px currentColor;
}
@keyframes actIntroFade { 0%,100% { opacity: 0; } 15%,78% { opacity: 1; } }
@keyframes actTitleArrival { from { opacity: 0; transform: translateY(22px) scale(.96); } 35%,100% { opacity: 1; transform: none; } }
#scr-tower-epilogue { position: fixed; inset: 0; z-index: 78; }
#scr-tower-epilogue .tower-scene {
  position: absolute; inset: 0; overflow: hidden; color: #ffe4e6;
  background: radial-gradient(ellipse at 68% 46%, #511536 0%, #180b23 38%, #06070f 78%);
}
.tower-scene::before {
  content: ''; position: absolute; inset: 60% 0 0;
  border-top: 1px solid #6d3453; background: linear-gradient(#251225, #090913);
}
#tower-hero, #tower-lee { position: absolute; bottom: 26%; width: clamp(74px, 24vmin, 178px); transition: transform 0.28s ease, opacity 0.4s ease; }
#tower-hero { left: 19%; transform-origin: 50% 85%; }
#tower-lee { right: 19%; transform-origin: 50% 60%; }
#tower-hero svg, #tower-lee svg { display: block; width: 100%; height: auto; max-height: 52vh; margin: 0 auto; }
.tower-impact {
  position: absolute; left: 28%; right: 23%; top: 47%; height: 6px; border-radius: 100%;
  background: #ffe4e6; box-shadow: 0 0 22px 9px #fb7185; opacity: 0; transform-origin: right center;
}
.tower-scene h2 {
  position: absolute; left: 0; right: 0; top: 10%; margin: 0; text-align: center;
  font-size: clamp(1.1rem, 4.6vmin, 2.15rem); text-shadow: 0 2px 15px #000;
}
.tower-dialog {
  position: absolute; left: 50%; bottom: max(14px, calc(4% + var(--safe-b))); transform: translateX(-50%);
  width: min(640px, 90vw); padding: 12px 20px; border-radius: 12px;
  background: rgba(12, 8, 22, 0.9); border: 2px solid rgba(251, 113, 133, 0.72);
  box-shadow: 0 12px 34px rgba(0, 0, 0, 0.85), 0 0 20px rgba(225, 29, 72, 0.28);
  opacity: 0; pointer-events: none; transition: opacity 0.3s ease, transform 0.3s ease;
  text-align: center; z-index: 10;
}
.tower-dialog.show { opacity: 1; }
.tower-dialog .td-speaker {
  font-size: clamp(0.74rem, 1.8vw, 0.88rem); font-weight: 900; color: #fda4af;
  letter-spacing: 0.1em; margin-bottom: 4px;
}
.tower-dialog .td-text {
  font-size: clamp(0.95rem, 2.5vw, 1.24rem); font-weight: 800; color: #fff1f2;
  line-height: 1.5; text-shadow: 0 2px 6px #000;
}
.tower-skip-btn {
  position: absolute; right: max(16px, var(--safe-r)); top: max(14px, var(--safe-t)); z-index: 12;
  padding: 6px 14px; border-radius: 999px; border: 1.5px solid rgba(255, 228, 230, 0.45);
  background: rgba(15, 23, 42, 0.72); color: #ffe4e6; font-size: 0.8rem; font-weight: 800;
  cursor: pointer; transition: background 0.15s, border-color 0.15s;
}
.tower-skip-btn:hover { background: rgba(190, 18, 60, 0.72); border-color: #fde047; }
#tower-hero.tower-strike { animation: towerHeroStrike 0.36s ease-out; }
#tower-lee.tower-hit-guard { animation: towerLeeGuard 0.32s ease-out; }
.tower-scene.knockdown #tower-hero { animation: towerHeroFalls 1.25s forwards; }
.tower-scene.knockdown .tower-impact { animation: towerImpact 1.1s forwards; }
.tower-scene.dissolving #tower-lee { animation: towerLeeDissolve 2.1s forwards; }
.tower-dissolve-mote {
  position: absolute; width: 8px; height: 8px; border-radius: 50%; pointer-events: none; z-index: 8;
  background: #f5d0fe; box-shadow: 0 0 12px 3px #e11d48;
  animation: towerMoteRise 1.6s ease-out forwards;
}
@keyframes towerHeroStrike {
  0% { transform: translateX(0) scale(1); }
  40% { transform: translateX(34%) scale(1.07) rotate(6deg); }
  100% { transform: translateX(0) scale(1); }
}
@keyframes towerLeeGuard {
  0%, 100% { transform: translateX(0); filter: brightness(1); }
  35% { transform: translateX(6px); filter: brightness(1.35); }
}
@keyframes towerHeroFalls {
  0% { transform: none; }
  25% { transform: translate(-10%, -10%) rotate(-18deg); }
  65%, 100% { transform: translate(-28%, 18%) rotate(-74deg); opacity: 0.92; }
}
@keyframes towerImpact {
  0% { opacity: 0; transform: scaleX(.1); }
  18%, 48% { opacity: 1; transform: scaleX(1); }
  100% { opacity: 0; transform: scaleX(1.04); }
}
@keyframes towerLeeDissolve {
  0% { opacity: 1; transform: translateY(0) scale(1); filter: brightness(1) blur(0px); }
  22% { opacity: 1; transform: translateY(-4px) scale(1.03); filter: brightness(1.8) drop-shadow(0 0 18px #f43f5e) blur(0.6px); }
  60% { opacity: 0.58; transform: translateY(-22px) scale(1.08); filter: brightness(2.4) hue-rotate(28deg) blur(3.5px); }
  100% { opacity: 0; transform: translateY(-54px) scale(1.16); filter: brightness(3) hue-rotate(48deg) blur(10px); }
}
@keyframes towerMoteRise {
  0% { opacity: 0.95; transform: translate(0, 0) scale(1); }
  100% { opacity: 0; transform: translate(var(--mx, 0px), var(--my, -110px)) scale(0.15); }
}
@media (max-height: 540px) {
  #tower-hero, #tower-lee { bottom: 24%; width: clamp(64px, 22vmin, 114px); }
  #tower-hero svg, #tower-lee svg { max-height: 44vh; width: auto; max-width: 100%; }
  .tower-scene h2 { top: max(10px, var(--safe-t)); font-size: clamp(1rem, 4.2vmin, 1.5rem); }
  .tower-dialog { padding: 8px 14px; bottom: max(8px, calc(2.5% + var(--safe-b))); }
}
@media (prefers-reduced-motion: reduce) {
  #act-intro.show, .act-intro-frame, #tower-hero.tower-strike, #tower-lee.tower-hit-guard,
  .tower-scene.knockdown #tower-hero, .tower-scene.knockdown .tower-impact, .tower-scene.dissolving #tower-lee { animation: none; }
  .tower-scene.knockdown #tower-hero { transform: translate(-21%, 17%) rotate(-73deg); }
  .tower-scene.dissolving #tower-lee { opacity: 0; }
}

/* ==================== 3. 羊皮紙地圖畫面 ==================== */
#scr-map, #map-overlay { background: rgba(10, 9, 8, 0.88); }
#map-overlay { display: none; position: fixed; inset: 0; z-index: 70; }
#map-overlay.open { display: block; animation: stsScreenFade 0.18s ease-out; }
#map-overlay.open .parchment-wrap, #scr-map.active .parchment-wrap { animation: stsPopIn 0.22s cubic-bezier(0.22, 1, 0.36, 1); }
.map-shell {
  width: 100%; height: 100%; padding-top: 52px;
  display: flex; align-items: center; justify-content: center; gap: 28px; position: relative;
}
.parchment-wrap {
  width: min(640px, 72vw); height: calc(100vh - 76px);
  background:
    radial-gradient(circle at 28% 20%, rgba(255,248,228,0.34), transparent 58%),
    repeating-linear-gradient(0deg, rgba(84, 68, 44, 0.03) 0px, rgba(84, 68, 44, 0.03) 2px, transparent 2px, transparent 9px),
    linear-gradient(180deg, #c6b99f 0%, #cfc3aa 48%, #b9aa8e 100%);
  border-left: 6px solid #72644e; border-right: 6px solid #72644e;
  box-shadow: inset 0 0 52px rgba(56, 44, 28, 0.52), 0 14px 44px rgba(0,0,0,0.88);
  overflow-y: auto; position: relative; scroll-behavior: smooth;
  touch-action: pan-y; contain: layout style;
}
.parchment-wrap::-webkit-scrollbar { width: 8px; }
.parchment-wrap::-webkit-scrollbar-thumb { background: #6b5e49; border-radius: 4px; }
.map-canvas { position: relative; width: 100%; margin: 0 auto; }
.map-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.map-node {
  position: absolute; transform: translate3d(-50%, -50%, 0);
  width: 46px; height: 46px; border-radius: 50%;
  display: grid; place-items: center; padding: 0;
  background: #231e19; border: 2.5px solid #574c3e;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255,245,220,0.16);
  color: #f3ead8; cursor: default; opacity: 0.9; transition: transform 0.16s ease, box-shadow 0.16s ease;
}
.map-node svg { width: 30px; height: 30px; pointer-events: none; }
.map-emoji-ico {
  font-size: 1.65rem; line-height: 1; display: grid; place-items: center;
  text-shadow: 0 2px 3px rgba(0,0,0,0.88); pointer-events: none;
}
.map-emoji-ico.map-emoji-elite { font-size: 1.92rem; }
.map-node.mn-enemy    { background: radial-gradient(circle at 35% 30%, #4a3129, #241714); border-color: #b84239; }
.map-node.mn-elite    { width: 52px; height: 52px; background: radial-gradient(circle at 35% 30%, #7a211d, #320a09); border: 3px solid #d4793b; box-shadow: 0 3px 12px rgba(148,32,26,0.62); }
.map-node.mn-elite svg { width: 35px; height: 35px; }
.map-node.mn-event    { background: radial-gradient(circle at 35% 30%, #492a69, #221136); border-color: #a982c9; }
.map-node.mn-shop     { background: radial-gradient(circle at 35% 30%, #244f32, #102618); border-color: #d4b054; }
.map-node.mn-rest     { background: radial-gradient(circle at 35% 30%, #75341c, #38160a); border-color: #d9874c; }
.map-node.mn-treasure { background: radial-gradient(circle at 35% 30%, #264761, #132536); border-color: #dec068; }
.map-node.mn-boss     { width: 82px; height: 82px; background: radial-gradient(circle at 35% 30%, #7c1c2e, #2b0810); border: 3.5px solid #d8b566; box-shadow: 0 6px 20px rgba(128,22,42,0.72); overflow: visible; }
.map-node.mn-boss svg { width: 62px; height: 62px; }
.map-boss-caption {
  position: absolute; top: -24px; left: 50%; transform: translateX(-50%);
  padding: 2px 10px; border-radius: 4px; white-space: nowrap; pointer-events: none;
  background: rgba(24, 20, 16, 0.94); border: 1.5px solid #c9a456;
  color: #f3de9b; font-size: 0.74rem; font-weight: 900; font-family: var(--sts-serif); letter-spacing: 0.8px;
  box-shadow: 0 3px 10px rgba(0,0,0,0.85); text-shadow: 0 1px 2px #000;
}
.map-node.visited { opacity: 0.78; box-shadow: 0 0 0 3px #423221, 0 2px 6px rgba(0,0,0,0.5); }
.map-visited-mark {
  position: absolute; right: -4px; bottom: -4px;
  width: 18px; height: 18px; border-radius: 50%;
  background: #2f7a44; border: 2px solid #f5e6bd; color: #fff;
  font-size: 0.68rem; font-weight: 900; display: grid; place-items: center;
  box-shadow: 0 2px 4px rgba(0,0,0,0.75);
}
.map-node.reachable {
  opacity: 1; cursor: pointer; will-change: transform;
  box-shadow: 0 0 0 3px #e8c76e, 0 0 16px rgba(216, 181, 102, 0.85), 0 4px 12px rgba(0,0,0,0.72);
  animation: nodePulse 1.35s ease-in-out infinite;
}
.map-node.reachable:hover { transform: translate3d(-50%, -50%, 0) scale3d(1.22, 1.22, 1); z-index: 6; }
@keyframes nodePulse { 0%,100%{transform:translate3d(-50%,-50%,0) scale3d(1,1,1);} 50%{transform:translate3d(-50%,-50%,0) scale3d(1.12,1.12,1);} }
.map-floor-tag {
  position: absolute; left: 10px; transform: translateY(-50%);
  font-size: 0.74rem; font-weight: 900; font-family: var(--sts-serif); color: rgba(45, 36, 24, 0.82); pointer-events: none;
}

.map-legend {
  width: 210px; padding: 18px 16px;
  background: linear-gradient(180deg, var(--sts-panel-top) 0%, var(--sts-panel-bot) 100%);
  color: var(--sts-ivory); border-radius: 7px;
  box-shadow: inset 0 0 0 1px rgba(235,215,170,0.14), 0 12px 30px rgba(0,0,0,0.85);
  border: 2px solid var(--sts-brass); flex-shrink: 0;
}
.map-legend h3 { text-align: center; font-size: 1.14rem; font-weight: 900; font-family: var(--sts-serif); letter-spacing: 2px; color: #e8c76e; margin-bottom: 12px; border-bottom: 1.5px solid rgba(180,152,102,0.32); padding-bottom: 6px; }
.legend-list { display: flex; flex-direction: column; gap: 9px; }
.legend-row { display: flex; align-items: center; gap: 11px; font-size: 0.92rem; font-weight: 800; color: #e5d8c0; }
.legend-medallion {
  width: 30px; height: 30px; border-radius: 50%; flex-shrink: 0;
  display: grid; place-items: center; border: 2px solid #8c7b62;
  box-shadow: 0 2px 5px rgba(0,0,0,0.65);
}
.legend-medallion svg { width: 20px; height: 20px; }
.legend-medallion .map-emoji-ico { font-size: 1.16rem; }
.legend-medallion .map-emoji-ico.map-emoji-elite { font-size: 1.24rem; }
.legend-medallion.mn-enemy    { background: #36221c; border-color: #b84239; }
.legend-medallion.mn-elite    { background: #5a1514; border-color: #d4793b; }
.legend-medallion.mn-event    { background: #381e54; border-color: #a982c9; }
.legend-medallion.mn-shop     { background: #193b25; border-color: #d4b054; }
.legend-medallion.mn-rest     { background: #5c2512; border-color: #d9874c; }
.legend-medallion.mn-treasure { background: #1c354a; border-color: #dec068; }
.legend-medallion.mn-boss     { background: #631426; border-color: #d8b566; }
@media (max-width: 820px) {
  .map-shell { flex-direction: column; gap: 8px; padding-top: 46px; padding-bottom: 10px; }
  .parchment-wrap { width: 94vw; height: calc(100dvh - 122px); }
  .map-legend { width: 94vw; padding: 8px 10px; border-radius: 6px; }
  .map-legend h3 { display: none; }
  .legend-list { flex-direction: row; flex-wrap: wrap; justify-content: center; gap: 6px 10px; }
  .legend-row { font-size: 0.76rem; gap: 5px; }
  .legend-medallion { width: 22px; height: 22px; }
  .legend-medallion svg { width: 15px; height: 15px; }
  .legend-medallion .map-emoji-ico { font-size: 0.92rem; }
  .legend-medallion .map-emoji-ico.map-emoji-elite { font-size: 0.98rem; }
}

@media (max-width: 480px) {
  .map-canvas.wide-map .map-node:not(.mn-boss) { width: 29px; height: 29px; }
  .map-canvas.wide-map .map-node.mn-elite { width: 33px; height: 33px; }
  .map-canvas.wide-map .map-node:not(.mn-boss) svg { width: 19px; height: 19px; }
  .map-canvas.wide-map .map-emoji-ico { font-size: 1.1rem; }
  .map-canvas.wide-map .map-floor-tag { left: 4px; font-size: 0.63rem; }
}

/* ==================== 4. 戰鬥畫面 & GPU 流暢動畫 ==================== */
.battle-stage {
  position: absolute; inset: 48px 0 calc(var(--stage-bottom) + var(--safe-b)) 0;
  display: flex; align-items: flex-end; justify-content: space-between;
  padding: 0 max(168px, 11%) 16px max(120px, 11%); z-index: 10;
}
@keyframes unitBreathe {
  0%,100% { transform: translate3d(0, 0, 0) scaleY(1); }
  50%     { transform: translate3d(0, -3px, 0) scaleY(1.015); }
}
#hero-sprite { position: relative; display: flex; align-items: center; justify-content: center; }
#hero-sprite svg, .enemy-unit > svg {
  animation: unitBreathe 3.2s ease-in-out infinite;
  transform-origin: center bottom;
}
.enemy-unit.is-final-boss > .lee-combat-art {
  width: 256px; height: 268px; max-height: 268px;
}
.lee-combat-art {
  position: relative; flex: none; aspect-ratio: 256 / 268;
  animation: unitBreathe 3.2s ease-in-out infinite;
  transform-origin: center bottom;
}
.lee-combat-art > svg { display: block; width: 100%; height: 100%; }
.lee-combat-art > img {
  position: absolute; left: 2.5%; top: 1.56%; width: 95%; height: 95.31%;
  object-fit: contain; object-position: center bottom; pointer-events: none;
}
.lee-portrait-awakened { visibility: hidden; }
.lee-awakened .awakened-portrait-ready > .lee-portrait-awakened { visibility: visible; }
.lee-awakened .awakened-portrait-ready > .lee-portrait-original { visibility: hidden; }
/* 終焉「CodeName:Lee」專屬技能全螢幕特寫動畫 */
.lee-skill-cutin {
  position: fixed; inset: 0; z-index: 155; pointer-events: none;
  display: flex; align-items: center; justify-content: center; overflow: hidden;
  background: radial-gradient(ellipse at 65% 50%, rgba(136, 19, 55, 0.56) 0%, rgba(16, 6, 12, 0.84) 72%);
  animation: leeCutinFade 1.38s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
body.fast-mode .lee-skill-cutin { animation-duration: 0.78s; }
.lee-skill-cutin.tone-awaken {
  background: radial-gradient(ellipse at 65% 50%, rgba(166, 98, 22, 0.52) 0%, rgba(18, 10, 8, 0.82) 72%);
}
.lee-cutin-band {
  position: relative; width: 100%; padding: clamp(16px, 3.6vh, 34px) 6vw;
  background: linear-gradient(90deg, rgba(16, 6, 12, 0.94) 0%, rgba(74, 14, 30, 0.95) 55%, rgba(16, 6, 12, 0.92) 100%);
  border-top: 2.5px solid #e8c76e; border-bottom: 2.5px solid #e8c76e;
  box-shadow: 0 0 42px rgba(204, 36, 68, 0.55);
  display: flex; align-items: center; justify-content: center; gap: clamp(14px, 3vw, 38px);
  animation: leeBandSlide 1.38s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
body.fast-mode .lee-cutin-band { animation-duration: 0.78s; }
.lee-skill-cutin.tone-awaken .lee-cutin-band {
  background: linear-gradient(90deg, rgba(20, 12, 8, 0.94) 0%, rgba(92, 46, 14, 0.95) 55%, rgba(20, 12, 8, 0.92) 100%);
  box-shadow: 0 0 42px rgba(216, 165, 58, 0.55);
}
.lee-cutin-portrait {
  height: clamp(110px, 30vh, 230px); width: auto; flex-shrink: 0;
  animation: leePortraitRush 1.38s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
body.fast-mode .lee-cutin-portrait { animation-duration: 0.78s; }
.lee-cutin-copy { text-align: left; max-width: min(560px, 64vw); }
.lee-cutin-kicker {
  font-size: clamp(0.76rem, 1.8vw, 0.95rem); font-weight: 900; font-family: var(--sts-serif);
  color: #f3b8c4; letter-spacing: 3px; margin-bottom: 4px; text-shadow: 0 2px 6px #000;
}
.lee-cutin-title {
  font-size: clamp(1.65rem, 5.4vw, 3.35rem); font-weight: 900; font-family: var(--sts-serif);
  color: #faf0d2; letter-spacing: 4px; line-height: 1.12;
  text-shadow: 0 3px 16px rgba(225, 29, 72, 0.85), 0 2px 6px #000;
}
.lee-cutin-sub {
  margin-top: 6px; font-size: clamp(0.82rem, 2vw, 1.08rem); font-weight: 800;
  color: #f0d788; letter-spacing: 1.5px; text-shadow: 0 2px 6px #000;
}
.lee-cutin-ring {
  position: absolute; width: min(56vw, 420px); height: min(56vw, 420px); border-radius: 50%;
  border: 3px solid rgba(244, 63, 94, 0.72); pointer-events: none;
  animation: leeRingExpand 1.15s ease-out forwards;
}
@keyframes leeCutinFade {
  0%   { opacity: 0; }
  12%  { opacity: 1; }
  80%  { opacity: 1; }
  100% { opacity: 0; }
}
@keyframes leeBandSlide {
  0%   { transform: scaleY(0.15) translate3d(-40px, 0, 0); }
  15%  { transform: scaleY(1) translate3d(0, 0, 0); }
  82%  { transform: scaleY(1) translate3d(0, 0, 0); }
  100% { transform: scaleY(0.55) translate3d(32px, 0, 0); }
}
@keyframes leePortraitRush {
  0%   { opacity: 0; transform: translate3d(60px, 0, 0) scale3d(0.86, 0.86, 1); }
  18%  { opacity: 1; transform: translate3d(0, 0, 0) scale3d(1.04, 1.04, 1); }
  82%  { opacity: 1; transform: translate3d(-6px, 0, 0) scale3d(1.06, 1.06, 1); }
  100% { opacity: 0; transform: translate3d(-24px, 0, 0) scale3d(1.1, 1.1, 1); }
}
@keyframes leeRingExpand {
  0%   { opacity: 0.9; transform: scale3d(0.3, 0.3, 1); }
  100% { opacity: 0; transform: scale3d(1.75, 1.75, 1); }
}
.hero-side { position:relative; min-width:0; }
.hero-unit {
  display: flex; flex-direction: column; align-items: center; position: relative;
  padding: 8px 12px; border-radius: 12px; transition: transform 0.14s ease, box-shadow 0.14s ease;
}
.hero-unit.hero-drop-hover {
  transform: scale3d(1.04, 1.04, 1);
  box-shadow: 0 0 0 2.5px #72bccf, 0 0 22px rgba(102, 184, 204, 0.48);
  background: rgba(84, 162, 184, 0.1);
}
.hero-unit.lunge { animation: heroLunge 0.3s cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes heroLunge {
  0% { transform: translate3d(0, 0, 0) scale(1); }
  40% { transform: translate3d(88px, 0, 0) scale(1.06) rotate(4deg); }
  100% { transform: translate3d(0, 0, 0) scale(1); }
}
.enemy-unit.lunge-left { animation: enemyLunge 0.34s cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes enemyLunge {
  0% { transform: translate3d(0, 0, 0) scale(1); }
  40% { transform: translate3d(-82px, 0, 0) scale(1.07) rotate(-5deg); }
  100% { transform: translate3d(0, 0, 0) scale(1); }
}
.hero-unit.shake, .enemy-unit.shake { animation: hitRecoil 0.28s ease; }
@keyframes hitRecoil {
  0%,100% { transform: translate3d(0, 0, 0); }
  22% { transform: translate3d(-12px, 0, 0); }
  58% { transform: translate3d(9px, 0, 0); }
}
.hero-unit::after, .enemy-unit::after {
  content: ''; position: absolute; inset: -4px; border-radius: inherit; pointer-events: none;
  opacity: 0; will-change: transform, opacity;
}
.aura-pulse-blue::after {
  box-shadow: 0 0 24px 4px rgba(98,176,198,0.62);
  animation: auraGlowFade 0.42s ease;
}
.aura-pulse-gold::after {
  box-shadow: 0 0 24px 4px rgba(216,181,102,0.65);
  animation: auraGlowFade 0.42s ease;
}
.aura-pulse-purple::after {
  box-shadow: 0 0 24px 4px rgba(176,124,209,0.62);
  animation: auraGlowFade 0.42s ease;
}
.aura-pulse-blue, .aura-pulse-gold, .aura-pulse-purple { animation: auraScalePulse 0.42s ease; }
@keyframes auraScalePulse {
  0%, 100% { transform: scale3d(1, 1, 1); }
  45%      { transform: scale3d(1.03, 1.03, 1); }
}
@keyframes auraGlowFade {
  0%, 100% { opacity: 0; transform: scale3d(0.96, 0.96, 1); }
  45%      { opacity: 1; transform: scale3d(1.02, 1.02, 1); }
}

/* 斬擊特效 */
.slash-vfx {
  position: absolute; top: 38%; left: 50%; width: 120px; height: 120px;
  transform: translate3d(-50%, -50%, 0); pointer-events: none; z-index: 45;
  animation: slashFlash 0.32s ease-out forwards;
}
@keyframes slashFlash {
  0% { opacity: 0; transform: translate3d(-50%,-50%,0) scale3d(0.4,0.4,1) rotate(-25deg); }
  35% { opacity: 1; transform: translate3d(-50%,-50%,0) scale3d(1.18,1.18,1) rotate(0deg); }
  100% { opacity: 0; transform: translate3d(-50%,-50%,0) scale3d(1.42,1.42,1) rotate(12deg); }
}

.enemies-wrap { display: flex; align-items: flex-end; gap: 44px; }
.enemy-unit {
  display: flex; flex-direction: column; align-items: center; position: relative;
  padding: 10px 14px; border-radius: 12px; transition: transform 0.14s ease, box-shadow 0.14s ease;
}
.enemy-unit.enemy-dead { visibility: hidden; pointer-events: none; }
#battle-stage.flank-layout {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: end; justify-items: center; gap: 2px;
  padding: 0 clamp(4px, 7vw, 105px) 12px;
}
.flank-layout .enemies-wrap { display: contents; }
.flank-layout .hero-side { grid-column: 2; grid-row: 1; min-width: 0; }
.flank-layout .enemy-unit { grid-row: 1; min-width: 0; max-width: 100%; }
.flank-layout .enemy-unit[data-flank="left"] { grid-column: 1; }
.flank-layout .enemy-unit[data-flank="right"] { grid-column: 3; }
.flank-layout .unit-name { max-width: 100%; white-space: normal; text-align: center; overflow-wrap: anywhere; }
.flank-layout #hero-sprite svg, .flank-layout .enemy-unit > svg { max-width: 100%; }
.flank-layout.facing-left #hero-sprite > svg { transform: scaleX(-1); }
.flank-layout .enemy-unit[data-flank="left"].lunge-left { animation-name: enemyLungeRight; }
@keyframes enemyLungeRight { 0%,100% { transform: translate3d(0,0,0); } 43% { transform: translate3d(21px,0,0) scale(1.06); } }
.enemy-unit.drop-hover {
  transform: scale3d(1.06, 1.06, 1);
  box-shadow: 0 0 0 2.5px #d95248, 0 0 24px rgba(204, 62, 54, 0.62);
  background: rgba(185, 48, 42, 0.14);
}

/* 獨立分開的敵人意圖（原版尖塔浮動武器/護盾/符文風格） */
.enemy-intent {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  margin-bottom: 6px; padding: 0; border: none; background: transparent;
  font-size: 1.32rem; font-weight: 900; color: var(--sts-ivory);
  text-shadow: 0 2px 4px #000, -1px -1px 0 #120e0c, 1px -1px 0 #120e0c, -1px 1px 0 #120e0c, 1px 1px 0 #120e0c;
  min-height: 36px; cursor: help; position: relative;
  animation: intentFloat 2.4s ease-in-out infinite;
}
@keyframes intentFloat { 0%,100%{transform:translate3d(0,0,0);} 50%{transform:translate3d(0,-4px,0);} }
.intent-svg { width: 32px; height: 32px; flex-shrink: 0; }
.intent-attack .intent-val { color: #f2b4ab; }
.intent-defend .intent-val { color: #aad7e6; }
.intent-buff   .intent-val { color: #f0d788; font-size: 1.02rem; }
.intent-debuff .intent-val { color: #dfc2f0; font-size: 0.96rem; }

.unit-name { font-size: 0.85rem; font-weight: 800; font-family: var(--sts-serif); color: #e8dcc4; text-shadow: 0 2px 4px #000; margin-top: 2px; letter-spacing: 0.5px; }
.unit-hp-wrap {
  width: 138px; height: 17px; background: #191412; border: 1.5px solid #090706;
  border-radius: 5px; overflow: visible; position: relative; margin-top: 6px;
  box-shadow: inset 0 1px 3px rgba(0,0,0,0.85), 0 2px 6px rgba(0,0,0,0.82); transition: border-color 0.2s, box-shadow 0.2s;
}
.unit-hp-wrap.has-block {
  border-color: #7ebfd4;
  box-shadow: 0 0 10px rgba(96, 175, 201, 0.65), 0 2px 6px rgba(0,0,0,0.85);
}
.unit-hp-track {
  position: relative; width: 100%; height: 100%; border-radius: 3px; overflow: hidden;
  background: #1a1412;
}
.unit-hp-wrap.has-block .unit-hp-track {
  background: linear-gradient(180deg, rgba(35, 86, 108, 0.52), rgba(20, 52, 68, 0.68));
}
.unit-hp-fill { height: 100%; background: linear-gradient(180deg, #bf3939 0%, #8e2121 62%, #6e1616 100%); transition: width 0.24s ease-out; }
.unit-hp-fill.shielded {
  background: linear-gradient(180deg, #74bdd4 0%, #3d87a3 55%, #23586e 100%);
  box-shadow: inset 0 1px 0 rgba(224, 244, 250, 0.5);
}
.unit-hp-txt {
  position: absolute; inset: 0; display: grid; place-items: center;
  font-size: 0.74rem; font-weight: 900; color: #fdf8ee;
  text-shadow: 0 1px 3px #000, -1px 0 1px rgba(0,0,0,0.8), 1px 0 1px rgba(0,0,0,0.8);
}
.hp-block-shield {
  display: none; position: absolute; left: -14px; top: 50%; transform: translateY(-50%);
  width: 28px; height: 30px; z-index: 8; cursor: help;
  align-items: center; justify-content: center;
}
.hp-block-shield.show { display: flex; animation: shieldPopIn 0.2s cubic-bezier(0.16, 1, 0.3, 1); }
@keyframes shieldPopIn { 0%{transform:translateY(-50%) scale3d(0.55,0.55,1);} 100%{transform:translateY(-50%) scale3d(1,1,1);} }
.hp-block-shield svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.hp-block-val {
  position: relative; z-index: 2; font-size: 0.78rem; font-weight: 900; color: #ffffff;
  line-height: 1; margin-top: -1px; pointer-events: none;
  text-shadow: 0 1px 3px #000, -1px -1px 0 #122d3b, 1px -1px 0 #122d3b, -1px 1px 0 #122d3b, 1px 1px 0 #122d3b;
}
/* 敵人施加效果於我方角色中心的技能名稱動畫 */
.hero-fx-overlay {
  position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
  pointer-events: none; z-index: 65;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  white-space: nowrap;
}
.hero-fx-ring {
  position: absolute; width: 124px; height: 124px; border-radius: 50%;
  border: 3px solid #b582d1;
  box-shadow: 0 0 20px rgba(176, 124, 209, 0.75), inset 0 0 14px rgba(145, 86, 184, 0.45);
  animation: heroFxRing 1.24s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.hero-fx-overlay.tone-vuln .hero-fx-ring { border-color: #d9824c; box-shadow: 0 0 20px rgba(217,130,76,0.75), inset 0 0 14px rgba(186,88,36,0.48); }
.hero-fx-overlay.tone-frail .hero-fx-ring { border-color: #6bb3c9; box-shadow: 0 0 20px rgba(107,179,201,0.75), inset 0 0 14px rgba(56,128,154,0.48); }
.hero-fx-overlay.tone-block .hero-fx-ring { border-color: #d8b566; box-shadow: 0 0 22px rgba(216,181,102,0.82), inset 0 0 14px rgba(176,130,44,0.48); }
@keyframes heroFxRing {
  0%   { opacity: 0.95; transform: scale3d(0.32, 0.32, 1); }
  52%  { opacity: 0.82; transform: scale3d(1.14, 1.14, 1); }
  100% { opacity: 0; transform: scale3d(1.48, 1.48, 1); }
}
.hero-fx-plate {
  position: relative; z-index: 2;
  background: linear-gradient(180deg, #2f1f3d 0%, #191021 100%);
  border: 2px solid #b88fd4; border-radius: 6px;
  padding: 9px 18px; text-align: center;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.96), inset 0 1px 0 rgba(255, 245, 225, 0.2);
  animation: heroFxPlate 1.82s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.hero-fx-overlay.tone-vuln .hero-fx-plate {
  background: linear-gradient(180deg, #421f13 0%, #210e08 100%);
  border-color: #d9824c;
}
.hero-fx-overlay.tone-frail .hero-fx-plate {
  background: linear-gradient(180deg, #16303d 0%, #0b1b24 100%);
  border-color: #6bb3c9;
}
.hero-fx-overlay.tone-block .hero-fx-plate {
  background: linear-gradient(180deg, #3b2d13 0%, #1c1508 100%);
  border-color: #d8b566;
}
@keyframes heroFxPlate {
  0%   { opacity: 0; transform: scale3d(0.58,0.58,1) translate3d(0,10px,0); }
  10%  { opacity: 1; transform: scale3d(1.05,1.05,1) translate3d(0,-2px,0); }
  17%  { opacity: 1; transform: scale3d(1,1,1) translate3d(0,0,0); }
  84%  { opacity: 1; transform: scale3d(1,1,1) translate3d(0,0,0); }
  100% { opacity: 0; transform: scale3d(0.96,0.96,1) translate3d(0,-14px,0); }
}
.hero-fx-name {
  font-size: 1.12rem; font-weight: 900; font-family: var(--sts-serif); color: #fbf4e6; letter-spacing: 1px;
  text-shadow: 0 2px 4px #000;
}
.hero-fx-sub {
  font-size: 0.86rem; font-weight: 800; color: #dfc2f0; margin-top: 4px;
  text-shadow: 0 1px 3px #000;
}
.hero-fx-overlay.tone-vuln .hero-fx-sub { color: #f0bc92; }
.hero-fx-overlay.tone-frail .hero-fx-sub { color: #aad7e6; }
.hero-fx-overlay.tone-block .hero-fx-sub { color: #f0d788; }

.unit-badges { display: flex; gap: 6px; margin-top: 6px; min-height: 30px; flex-wrap: wrap; justify-content: center; max-width: 178px; }
.mini-badge {
  position: relative; width: 28px; height: 28px;
  display: inline-flex; align-items: center; justify-content: center;
  border-radius: 4px; background: rgba(24, 21, 18, 0.88);
  border: 1.5px solid rgba(154, 134, 98, 0.52);
  box-shadow: 0 2px 6px rgba(0,0,0,0.82);
  cursor: help; transition: transform 0.12s ease; flex-shrink: 0;
}
.mini-badge:hover { transform: scale3d(1.16, 1.16, 1); z-index: 8; border-color: var(--sts-brass-hi); }
.mini-badge:active { transform: scale3d(0.92, 0.92, 1); }
.mini-badge .sb-svg { width: 22px; height: 22px; pointer-events: none; }
.mini-badge .sb-num {
  position: absolute; right: -4px; bottom: -5px;
  font-size: 0.72rem; font-weight: 900; line-height: 1; color: #fcf6ea; pointer-events: none;
  text-shadow: 0 1px 3px #000, -1px -1px 0 #120e0c, 1px -1px 0 #120e0c, -1px 1px 0 #120e0c, 1px 1px 0 #120e0c;
}
.mb-blk { border-color: rgba(102, 174, 198, 0.78); background: rgba(18, 38, 48, 0.88); }
.mb-vuln { border-color: rgba(217, 118, 62, 0.82); background: rgba(52, 24, 14, 0.88); }
.mb-weak { border-color: rgba(168, 108, 204, 0.8); background: rgba(36, 20, 48, 0.88); }
.mb-frail { border-color: rgba(94, 178, 194, 0.8); background: rgba(16, 40, 46, 0.88); }
.mb-crack { border-color: rgba(209, 76, 76, 0.85); background: rgba(54, 16, 18, 0.9); }
.mb-crack .sb-num { font-size: 0.62rem; right: -7px; color: #f5bfb8; }
.mb-poison { border-color: #6bbf79; background: #183022; }
.mb-mech { border-color: rgba(212, 172, 82, 0.78); background: rgba(44, 33, 14, 0.88); }
.mb-ghost { border-color: rgba(218, 212, 198, 0.88); background: rgba(58, 56, 52, 0.9); box-shadow: 0 0 8px rgba(218, 212, 198, 0.35), 0 2px 6px rgba(0,0,0,0.78); }
.hero-unit.is-intangible #hero-sprite svg,
.enemy-unit.is-intangible > svg {
  opacity: 0.56;
  filter: saturate(0.42) brightness(1.18);
}

/* 動態卡牌即時數值高亮 (原版柔和翠綠=強化 / 暗紅=削弱) */
.num-up { color: #7ed984; font-weight: 900; }
.num-down { color: #e87b74; font-weight: 900; }

/* 原版尖塔懸停 / 長按堆疊資訊卡（鍛鐵木刻牌匾） */
#sts-info-popup {
  display: none; position: fixed; z-index: 92; pointer-events: none;
  flex-direction: column; gap: 10px; width: 270px;
}
#sts-info-popup.show { display: flex; }
.sts-tip-card {
  background: linear-gradient(180deg, var(--sts-slate-top) 0%, var(--sts-slate-bot) 100%);
  border: 2px solid var(--sts-brass); border-radius: 6px;
  padding: 12px 15px;
  box-shadow: inset 0 0 0 1px rgba(239, 224, 188, 0.14), 0 12px 28px rgba(0,0,0,0.9);
}
.sts-tip-title {
  font-size: 1.04rem; font-weight: 900; font-family: var(--sts-serif); color: #e8c76e;
  display: flex; align-items: center; gap: 7px; margin-bottom: 6px;
  text-shadow: 0 1px 4px #000;
}
.sts-tip-body {
  font-size: 0.9rem; line-height: 1.52; color: var(--sts-ivory); font-weight: 600;
  text-shadow: 0 1px 3px #000;
}
.hl-y { color: #edd182; font-weight: 800; }
.hl-b { color: #9ad2e3; font-weight: 900; }
.hl-r { color: #eda39a; font-weight: 800; }

.hero-mech-bar { display: flex; gap: 5px; margin-bottom: 6px; flex-wrap: nowrap; }
.mech-pip {
  padding: 2px 8px; border-radius: 4px; font-size: 0.72rem; font-weight: 800; font-family: var(--sts-serif);
  white-space: nowrap;
  background: rgba(24, 21, 18, 0.84); border: 1.5px solid #574c3d; color: #8c7e6b;
  transition: border-color 0.18s ease, background-color 0.18s ease, color 0.18s ease;
}
.mech-pip.on-des { background: rgba(156, 98, 28, 0.42); border-color: #d8b566; color: #f7e6bd; }
.mech-pip.on-tdes { background: rgba(114, 60, 148, 0.42); border-color: #b88fd4; color: #eedcf7; }
.mech-pip.on-aes { background: rgba(42, 102, 122, 0.48); border-color: #7ebfd4; color: #e0f1f7; }
.mech-pip.skip { text-decoration: line-through; opacity: 0.35; }

.dmg-pop {
  position: absolute; top: 8px; left: 50%; transform: translate3d(-50%, 0, 0);
  font-size: 1.55rem; font-weight: 900; font-family: var(--sts-serif); pointer-events: none; z-index: 48;
  text-shadow: 0 2px 6px #000, -1px -1px 0 #120e0c, 1px 1px 0 #120e0c;
  animation: dmgFloat 0.82s ease-out forwards;
}
@keyframes dmgFloat { 0%{opacity:1;transform:translate3d(-50%,0,0) scale3d(1.16,1.16,1);} 100%{opacity:0;transform:translate3d(-50%,-48px,0) scale3d(0.95,0.95,1);} }

/* ==================== 回合切換橫幅動畫（原版古金絲帶橫幅） ==================== */
#turn-banner {
  position: fixed; left: 0; right: 0; top: 38%; z-index: 88;
  pointer-events: none; display: flex; flex-direction: column; align-items: center; justify-content: center;
  padding: 20px 0;
  background: linear-gradient(90deg, transparent 0%, rgba(20, 17, 14, 0.94) 22%, rgba(20, 17, 14, 0.94) 78%, transparent 100%);
  border-top: 2px solid rgba(201, 164, 86, 0.72);
  border-bottom: 2px solid rgba(201, 164, 86, 0.72);
  opacity: 0; transform: scaleY(0.2);
}
#turn-banner.play {
  animation: bannerSweep 0.54s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
body.fast-mode #turn-banner.play {
  animation-duration: 0.32s;
}
#drag-ghost-wrap > * { will-change: transform; }
@keyframes bannerSweep {
  0%   { opacity: 0; transform: scaleY(0.15) translate3d(-36px, 0, 0); }
  18%  { opacity: 1; transform: scaleY(1) translate3d(0, 0, 0); }
  76%  { opacity: 1; transform: scaleY(1) translate3d(0, 0, 0); }
  100% { opacity: 0; transform: scaleY(0.6) translate3d(36px, 0, 0); }
}
#tb-banner-main {
  font-size: 2.55rem; font-weight: 900; font-family: var(--sts-serif); letter-spacing: 6px; color: #f5e2b5;
  text-shadow: 0 3px 12px #000;
}
#tb-banner-sub {
  font-size: 1.02rem; font-weight: 700; font-family: var(--sts-serif); letter-spacing: 3px; color: #b8ab95;
  margin-top: 4px; text-shadow: 0 1px 4px #000;
}

/* ==================== 拖曳出牌層 + 指向箭頭 + 場中放置提示 ==================== */
#drag-layer {
  position: fixed; inset: 0; pointer-events: none; z-index: 82;
}
#drag-drop-zone {
  display: none; position: fixed; left: 10%; right: 10%; top: 64px; bottom: 235px;
  border: 2px dashed rgba(154, 198, 212, 0.38); border-radius: 14px;
  background: rgba(92, 152, 168, 0.04); pointer-events: none; z-index: 25;
  align-items: flex-start; justify-content: center; padding-top: 14px;
  color: rgba(226, 214, 190, 0.85); font-weight: 800; font-family: var(--sts-serif); font-size: 0.95rem; letter-spacing: 1.5px;
}
#drag-drop-zone.show { display: flex; }
#drag-drop-zone.card-drop {
  position: absolute;
  left: max(7%, calc(var(--safe-l) + 8px)); right: max(7%, calc(var(--safe-r) + 8px));
  top: max(14%, calc(var(--safe-t) + 48px));
  padding: clamp(4px, 2%, 14px) 8px 0;
  text-align: center;
}
#drag-drop-zone.card-drop.touch-drop {
  left: max(4%, calc(var(--safe-l) + 8px)); right: max(4%, calc(var(--safe-r) + 8px));
}
#drag-drop-zone.hot {
  border-color: rgba(216, 181, 102, 0.85); background: rgba(216, 181, 102, 0.08);
  color: #f0d788;
}

/* ==================== 戰鬥底部操作列（古銅能量球 / 牌堆 / 鍛鐵結束回合） ==================== */
.energy-orb {
  position: fixed; left: 24px; bottom: calc(114px + var(--safe-b)); z-index: 35;
  width: 72px; height: 72px; border-radius: 50%;
  background: radial-gradient(circle at 38% 32%, #faecc4 0%, #d4892a 42%, #7a2e12 78%, #260d05 100%);
  border: 3px solid #c99d45;
  box-shadow: 0 0 0 4px rgba(26, 18, 12, 0.94), 0 0 18px rgba(212, 137, 42, 0.45), inset 0 0 14px rgba(255,244,214,0.38);
  display: grid; place-items: center;
  font-size: 1.45rem; font-weight: 900; font-family: var(--sts-serif); color: #fff8e6;
  text-shadow: 0 2px 5px #000, -1px -1px 0 #3b1605, 1px 1px 0 #3b1605;
}
.energy-orb::before {
  content: ''; position: absolute; inset: -6px; border-radius: 50%;
  border: 2px solid rgba(154, 124, 68, 0.55); pointer-events: none;
}
.energy-orb.no-energy { animation: hitRecoil 0.28s ease; }

.pile-btn {
  position: fixed; bottom: calc(14px + var(--safe-b)); z-index: 35;
  width: 64px; height: 72px; border-radius: 8px; cursor: pointer;
  background: transparent; border: none; color: var(--sts-ivory);
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  transition: transform 0.14s ease; padding: 0;
}
.pile-btn:hover { transform: scale3d(1.1, 1.1, 1); }
.pile-btn.pulse { animation: pilePop 0.24s ease; }
@keyframes pilePop { 0%{transform:scale3d(1,1,1);} 50%{transform:scale3d(1.16,1.16,1);} 100%{transform:scale3d(1,1,1);} }
.pile-lbl {
  font-size: 0.65rem; font-weight: 800; font-family: var(--sts-serif); color: #e2d5be; letter-spacing: 0.5px;
  text-shadow: 0 1px 4px #000, 0 0 6px #000; margin-top: -2px;
}
#btn-draw-pile { left: 18px; }
#btn-discard-pile { right: 18px; }
#btn-exhaust-pile {
  right: 21px; bottom: calc(96px + var(--safe-b)); width: 58px; height: 58px;
  opacity: 0.72;
}
#btn-exhaust-pile.has-cards {
  opacity: 1;
}
.pile-badge {
  position: absolute; bottom: 4px; right: 0;
  min-width: 24px; height: 24px; border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #c93b3b, #781717);
  border: 2px solid #f2dfb3; color: #fff;
  font-size: 0.82rem; font-weight: 900; display: grid; place-items: center;
  box-shadow: 0 2px 6px rgba(0,0,0,0.85);
}

/* 原版鍛鐵六角「結束回合」按鈕 */
#btn-end-turn {
  position: fixed; right: 20px; bottom: calc(168px + var(--safe-b)); z-index: 35;
  width: 146px; height: 44px; padding: 0; border: none; background: transparent;
  cursor: pointer; display: grid; place-items: center;
  transition: transform 0.14s ease;
}
#btn-end-turn .end-turn-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
#btn-end-turn .end-turn-txt {
  position: relative; z-index: 2; font-size: 1.04rem; font-weight: 900; letter-spacing: 2px;
  color: #f6e7c4; text-shadow: 0 2px 5px #000;
  font-family: var(--sts-serif);
}
#btn-end-turn:hover:not(:disabled) {
  transform: scale3d(1.05, 1.05, 1);
}
#btn-end-turn:hover:not(:disabled) .end-turn-rim { stroke: #f0d788; }
#btn-end-turn:disabled { opacity: 0.45; cursor: not-allowed; }

/* 扇形手牌（原版做舊羊皮紙＋鍛鐵邊框質感） */
.hand-fan {
  position: fixed; bottom: calc(10px + var(--safe-b)); left: 50%; transform: translateX(-50%);
  display: flex; align-items: flex-end; justify-content: center;
  z-index: 30; pointer-events: none;
}
.sts-card {
  width: var(--card-w); height: var(--card-h); margin: 0 -8px;
  border-radius: 9px; padding: 7px;
  display: flex; flex-direction: column; justify-content: space-between;
  position: relative; pointer-events: auto; cursor: grab; touch-action: none;
  border: 3px solid #6b6152;
  box-shadow: inset 0 1px 0 rgba(255,244,218,0.22), inset 0 -2px 6px rgba(0,0,0,0.65), 0 8px 20px rgba(0,0,0,0.88);
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.14s ease, opacity 0.12s ease;
  transform-origin: bottom center;
  flex-shrink: 0;
  contain: layout style;
}

/* ==================== 平板 / 手機多裝置響應式斷點 ==================== */
@media (max-width: 1200px), (max-height: 760px) {
  :root { --card-w: 124px; --card-h: 174px; --art-h: 58px; --stage-bottom: 214px; }
  .battle-stage { padding: 0 max(136px, 11%) 12px max(96px, 10%); }
  .enemies-wrap { gap: 22px; }
  #hero-sprite svg, .enemy-unit > svg { max-height: 114px; width: auto; }
  .enemy-unit.is-final-boss > .lee-combat-art { max-height: 172px; width: auto; height: 172px; }
  .energy-orb { left: max(14px, var(--safe-l)); bottom: calc(98px + var(--safe-b)); width: 58px; height: 58px; font-size: 1.16rem; }
  #btn-end-turn { right: max(14px, var(--safe-r)); bottom: calc(140px + var(--safe-b)); width: 120px; height: 36px; }
  #btn-end-turn .end-turn-txt { font-size: 0.88rem; }
  .pile-btn { width: 54px; height: 62px; }
  .pile-btn svg { width: 44px; height: 46px; }
  #btn-draw-pile { left: max(10px, var(--safe-l)); }
  #btn-discard-pile { right: max(10px, var(--safe-r)); }
  #btn-exhaust-pile { right: max(13px, var(--safe-r)); bottom: calc(80px + var(--safe-b)); width: 48px; height: 48px; }
  #btn-exhaust-pile svg { width: 36px; height: 36px; }
  .sts-card { padding: 5px; border-width: 2.5px; }
  .card-orb { width: 26px; height: 26px; font-size: 0.88rem; top: -7px; left: -7px; border-width: 2px; }
  .card-banner { font-size: 0.7rem; padding: 2px 3px 2px 13px; letter-spacing: -0.2px; }
  .card-body-box { padding: 9px 4px 4px; }
  .card-body-text { font-size: 0.66rem; line-height: 1.28; }
  .card-type-pill { font-size: 0.58rem; padding: 1px 7px; bottom: -7px; }
}
@media (max-width: 760px) {
  :root { --card-w: 108px; --card-h: 154px; --art-h: 48px; --stage-bottom: 196px; }
  #sts-topbar { height: 38px; padding: 0 max(8px, var(--safe-r)) 0 max(8px, var(--safe-l)); }
  .tb-left, .tb-center, .tb-right { gap: 7px; }
  .tb-stat { font-size: 0.78rem; gap: 3px; }
  .tb-potions { padding: 1px 4px; gap: 3px; }
  .pot-slot { width: 24px; height: 24px; border-radius: 6px; }
  .pot-slot svg { width: 17px; height: 17px; }
  #tb-timer { display: none; }
  #sts-relic-bar { top: 42px; left: max(8px, var(--safe-l)); gap: 6px; }
  .relic-icon { width: 26px; height: 26px; font-size: 1.2rem; }
  .battle-stage { inset: 40px 0 calc(var(--stage-bottom) + var(--safe-b)) 0; padding: 0 max(112px, 12%) 10px max(78px, 10%); }
  .enemies-wrap { gap: 10px; }
  .enemy-unit { padding: 4px 6px; }
  #hero-sprite svg, .enemy-unit > svg { max-height: 92px; width: auto; }
  .enemy-unit.is-final-boss > .lee-combat-art { max-height: 138px; width: auto; height: 138px; }
  .unit-hp-wrap { width: 102px; height: 14px; }
  .unit-hp-txt { font-size: 0.66rem; }
  .hp-block-shield { left: -11px; width: 23px; height: 25px; }
  .hp-block-val { font-size: 0.68rem; }
  .unit-name { font-size: 0.74rem; }
  .energy-orb { left: max(10px, var(--safe-l)); bottom: calc(82px + var(--safe-b)); width: 48px; height: 48px; font-size: 0.98rem; }
  #btn-end-turn { right: max(10px, var(--safe-r)); bottom: calc(122px + var(--safe-b)); width: 98px; height: 32px; }
  #btn-end-turn .end-turn-txt { font-size: 0.8rem; letter-spacing: 1px; }
  .pile-btn { width: 46px; height: 54px; }
  .pile-btn svg { width: 36px; height: 38px; }
  .pile-lbl { font-size: 0.56rem; }
  .pile-badge { min-width: 19px; height: 19px; font-size: 0.7rem; }
  #btn-exhaust-pile { right: max(10px, var(--safe-r)); bottom: calc(70px + var(--safe-b)); width: 42px; height: 42px; }
  .card-orb { width: 23px; height: 23px; font-size: 0.78rem; top: -6px; left: -6px; }
  .card-banner { font-size: 0.65rem; padding: 2px 2px 2px 12px; }
  .card-body-text { font-size: 0.61rem; line-height: 1.24; }
  #select-info { left: 5%; top: 10%; max-width: 90vw; }
  #sel-name { font-size: 1.9rem; }
  #select-portrait { opacity: 0.28 !important; }
  .stone-row { bottom: 72px; gap: 12px; }
  .stone-btn { width: 76px; height: 76px; }
  .ribbon-btn { padding: 9px 24px; font-size: 0.94rem; bottom: calc(14px + var(--safe-b)); }
  #neow-whale { width: 58vw; bottom: 26%; }
  .speech-bubble { bottom: 48%; padding: 14px 22px; font-size: 1.05rem; }
  .neow-choices { left: 4%; width: 92vw; }
}
/* ==================== 手機橫屏專屬全螢幕比例適配 (max-height: 540px) ==================== */
@media (max-height: 540px) {
  :root { --card-w: 110px; --card-h: 142px; --art-h: 42px; --stage-bottom: 162px; }
  #sts-topbar { height: 34px; padding: 0 max(10px, var(--safe-r)) 0 max(10px, var(--safe-l)); }
  .tb-left, .tb-center, .tb-right { gap: 8px; }
  .tb-stat { font-size: 0.78rem; gap: 4px; }
  .tb-icon-btn { font-size: 0.92rem; padding: 2px 6px; }
  .tb-potions { padding: 1px 5px; gap: 4px; }
  .pot-slot { width: 24px; height: 24px; }
  .pot-slot svg { width: 18px; height: 18px; }
  #sts-relic-bar { top: 37px; left: max(10px, var(--safe-l)); gap: 6px; }
  .relic-icon { width: 24px; height: 24px; font-size: 1.15rem; }
  /* 戰鬥舞台與卡片（能量球與結束回合置於舞台下方兩側，絕不遮擋護甲值與敵人狀態） */
  .battle-stage { inset: 35px 0 calc(var(--stage-bottom) + var(--safe-b)) 0; padding: 0 max(112px, 13%, var(--safe-r)) 8px max(82px, 11%, var(--safe-l)); }
  .enemies-wrap { gap: 16px; }
  .enemy-unit { padding: 3px 6px; }
  .enemy-intent { min-height: 24px; font-size: 1.02rem; margin-bottom: 2px; }
  .intent-svg { width: 24px; height: 24px; }
  #hero-sprite svg, .enemy-unit > svg { max-height: 74px; width: auto; }
  .enemy-unit.is-final-boss > .lee-combat-art { max-height: 116px; width: auto; height: 116px; }
  .enemy-unit.is-final-boss .enemy-intent { margin-bottom: 0; min-height: 20px; }
  .unit-name { font-size: 0.72rem; margin-top: 1px; }
  .unit-hp-wrap { width: 106px; height: 14px; margin-top: 3px; }
  .unit-hp-txt { font-size: 0.64rem; }
  .hp-block-shield { left: -11px; width: 22px; height: 24px; }
  .hp-block-val { font-size: 0.66rem; }
  .unit-badges { margin-top: 3px; min-height: 22px; gap: 4px; }
  .mini-badge { width: 22px; height: 22px; }
  .mini-badge .sb-svg { width: 17px; height: 17px; }
  .mini-badge .sb-num { font-size: 0.62rem; }
  .hero-mech-bar { margin-bottom: 3px; gap: 4px; }
  .mech-pip { font-size: 0.64rem; padding: 1px 6px; }
  .hand-fan { bottom: calc(4px + var(--safe-b)); }
  .energy-orb { left: max(10px, var(--safe-l)); width: 44px; height: 44px; font-size: 0.94rem; bottom: calc(74px + var(--safe-b)); }
  #btn-end-turn { right: max(10px, var(--safe-r)); width: 92px; height: 30px; bottom: calc(108px + var(--safe-b)); }
  #btn-end-turn .end-turn-txt { font-size: 0.76rem; letter-spacing: 1px; }
  .pile-btn { width: 44px; height: 50px; bottom: calc(6px + var(--safe-b)); }
  .pile-btn svg { width: 34px; height: 36px; }
  .pile-lbl { font-size: 0.54rem; }
  #btn-exhaust-pile { right: max(10px, var(--safe-r)); bottom: calc(62px + var(--safe-b)); width: 36px; height: 36px; }
  #btn-exhaust-pile svg { width: 26px; height: 26px; }
  .sts-card { padding: 4px; border-radius: 9px; border-width: 2.2px; }
  .card-orb { width: 22px; height: 22px; font-size: 0.76rem; top: -6px; left: -6px; border-width: 1.8px; }
  .card-banner { font-size: 0.66rem; padding: 1.5px 2px 1.5px 12px; letter-spacing: -0.3px; }
  .card-art-frame { margin: 3px 0; }
  .card-type-pill { font-size: 0.56rem; padding: 1px 6px; bottom: -7px; }
  .card-body-box { padding: 8px 3px 3px; }
  .card-body-text { font-size: 0.6rem; line-height: 1.22; }
  .card-kw-line { margin-top: 2px; }
  /* 彈窗完整顯示不裁切（修復手機橫屏目前牌組／獎勵／百科被上下遮擋） */
  .modal-bg { padding: 6px max(10px, var(--safe-r)) 6px max(10px, var(--safe-l)); }
  .modal-inner { max-height: calc(var(--app-h, 100dvh) - 12px); padding: 10px 14px; border-radius: 10px; }
  .modal-inner .card-pick-row { gap: 12px; margin: 8px 0; }
  .modal-inner .sts-card { width: 118px; height: 162px; }
  .modal-inner .card-art-frame { height: 48px; }
  .modal-inner .card-banner { font-size: 0.68rem; padding: 2px 3px 2px 13px; }
  .modal-inner .card-body-text { font-size: 0.63rem; line-height: 1.26; }
  .modal-footer-bar { margin-top: 8px; padding-top: 8px; gap: 10px; }
  .upgrade-toggle-label { padding: 5px 12px; font-size: 0.8rem; }
  .settings-box { max-height: calc(var(--app-h, 100dvh) - 16px); overflow-y: auto; padding: 14px 18px; gap: 8px; }
  .action-btn { padding: 7px 16px; font-size: 0.84rem; }
  /* 主頁橫屏左右分佈 */
  .home-title-box { top: 10%; left: auto; right: max(6%, var(--safe-r)); transform: none; text-align: right; }
  .home-logo { font-size: clamp(2rem, 6vw, 3rem); letter-spacing: 3px; }
  .home-subtitle { font-size: 0.92rem; letter-spacing: 4px; margin-top: 4px; }
  .home-menu { left: max(5%, var(--safe-l)); bottom: 8%; gap: 4px; min-width: 210px; }
  .home-menu-btn { --home-button-inset: 14px; padding-block: 6px; font-size: 0.98rem; letter-spacing: 1px; }
  /* 角色選擇畫面：左右分區零重疊！（徹底修復圖2重疊問題） */
  .select-watermark { top: 8%; font-size: 2.2rem; }
  .select-prompt { top: 14%; bottom: auto; font-size: 1.05rem; }
  #select-portrait { right: 2%; width: 38vw; height: 92%; opacity: 0.28 !important; }
  #select-info {
    left: max(12px, var(--safe-l)); top: 10px; bottom: 48px;
    max-width: 52vw; overflow-y: auto; padding-right: 6px; touch-action: pan-y;
  }
  #sel-name { font-size: 1.4rem; margin-bottom: 4px; }
  .sel-stats { gap: 10px; font-size: 0.78rem; margin-bottom: 6px; flex-wrap: wrap; }
  .sel-desc { font-size: 0.74rem; line-height: 1.38; margin-bottom: 6px; }
  .sel-relic-box { gap: 8px; margin-bottom: 6px; }
  .sel-relic-icon { width: 28px; height: 28px; font-size: 1.35rem; }
  .sel-relic-name { font-size: 0.82rem; }
  .sel-relic-desc { font-size: 0.72rem; line-height: 1.3; }
  .sel-asc-row { margin-top: 5px; padding: 5px 8px; gap: 3px; }
  .sel-asc-toggle { font-size: 0.74rem; }
  .sel-asc-desc, .sel-asc-locked { font-size: 0.66rem; }
  .stone-row {
    left: auto; right: max(14px, var(--safe-r)); top: 46%; bottom: auto;
    transform: translateY(-50%); gap: 8px;
  }
  .stone-btn { width: 66px; height: 66px; border-width: 3px; }
  .stone-btn svg { width: 34px; height: 34px; }
  .stone-label { font-size: 0.68rem; }
  .ribbon-btn { padding: 7px 22px; font-size: 0.88rem; bottom: calc(8px + var(--safe-b)); }
  /* 涅奧 / 戰利品 / 事件 / 商店橫屏適配 */
  #neow-whale { width: 42vw; bottom: 18%; opacity: 0.7; }
  .speech-bubble { bottom: auto; top: 46px; padding: 8px 16px; font-size: 0.9rem; }
  .neow-choices { left: max(14px, var(--safe-l)); bottom: 10px; max-height: calc(var(--app-h, 100dvh) - 110px); overflow-y: auto; width: 62vw; }
  .sts-choice-bar { padding: 7px 12px; font-size: 0.82rem; }
  .loot-backdrop { top: 40px; bottom: 12px; padding: 12px 14px; }
  .loot-ribbon { font-size: 1.15rem; padding: 5px 28px; margin-bottom: 8px; }
  .loot-skip-arrow { right: max(16px, var(--safe-r)); bottom: 14px; padding: 9px 24px 9px 18px; font-size: 0.92rem; }
  .loot-tip { display: none; }
  .shop-stage { inset: 35px 0 0 0; padding: 6px 12px 48px; }
  .shop-card-slot .sts-card, .shop-sold-placeholder, .shop-remove-placard { width: 112px; height: 152px; }
  .shop-card-slot .card-art-frame { height: 44px; }
  .shop-leave-ribbon { bottom: calc(8px + var(--safe-b)); padding: 7px 24px 7px 16px; font-size: 0.9rem; }
}
/* 超矮橫屏（手機開啟瀏覽器網址列尚未切全螢幕時，可視高度僅 220~360px） */
@media (max-height: 360px) {
  :root { --card-w: 100px; --card-h: 126px; --art-h: 34px; --stage-bottom: 132px; }
  #sts-topbar { height: 30px; }
  #sts-relic-bar { top: 32px; }
  .battle-stage { inset: 30px 0 calc(var(--stage-bottom) + var(--safe-b)) 0; padding: 0 max(98px, 12%, var(--safe-r)) 6px max(68px, 10%, var(--safe-l)); }
  .energy-orb { width: 38px; height: 38px; font-size: 0.84rem; bottom: calc(56px + var(--safe-b)); }
  #btn-end-turn { width: 84px; height: 28px; bottom: calc(90px + var(--safe-b)); }
  #btn-exhaust-pile { bottom: calc(52px + var(--safe-b)); width: 32px; height: 32px; }
  .pile-btn { width: 40px; height: 44px; bottom: calc(4px + var(--safe-b)); }
  #hero-sprite svg, .enemy-unit > svg { max-height: 54px; }
  .enemy-unit.is-final-boss > .lee-combat-art { max-height: 84px; width: auto; height: 84px; }
  .enemy-intent { min-height: 18px; font-size: 0.88rem; }
  .intent-svg { width: 18px; height: 18px; }
  .unit-hp-wrap { width: 92px; height: 12px; }
  .card-orb { width: 20px; height: 20px; font-size: 0.7rem; top: -5px; left: -5px; }
  .card-banner { font-size: 0.62rem; padding: 1px 2px 1px 11px; }
  .card-body-box { padding: 7px 2px 2px; }
  .card-body-text { font-size: 0.56rem; line-height: 1.16; }
  .stone-btn { width: 56px; height: 56px; }
  .stone-btn svg { width: 28px; height: 28px; }
  #sel-name { font-size: 1.18rem; }
  .sel-stats, .sel-desc, .sel-relic-desc { font-size: 0.7rem; }
  .ribbon-btn { padding: 5px 18px; font-size: 0.82rem; bottom: 6px; }
}
.sts-card.card-entering {
  animation: drawFlyIn 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}
@keyframes drawFlyIn {
  0% { opacity: 0.2; transform: translate3d(-380px, 130px, 0) scale3d(0.34, 0.34, 1) rotate(-32deg); }
  100% { opacity: 1; }
}
.sts-card.dragging-source { opacity: 0.15 !important; pointer-events: none; }
/* ==================== 原版尖塔卡背質感與職業塗裝 ==================== */
.sts-card.c-des {
  background-color: #4f1a17;
  background-image:
    repeating-linear-gradient(135deg, rgba(255,235,205,0.03) 0px, rgba(255,235,205,0.03) 3px, transparent 3px, transparent 9px),
    linear-gradient(180deg, #6e2620 0%, #4a1714 54%, #2e0e0c 100%);
  border-color: #9e7e49;
}
.sts-card.c-3des {
  background-color: #321b42;
  background-image:
    repeating-linear-gradient(135deg, rgba(245,230,255,0.03) 0px, rgba(245,230,255,0.03) 3px, transparent 3px, transparent 9px),
    linear-gradient(180deg, #4a2a5e 0%, #311a40 54%, #1d0f28 100%);
  border-color: #9376ab;
}
.sts-card.c-aes {
  background-color: #193744;
  background-image:
    repeating-linear-gradient(135deg, rgba(220,245,255,0.03) 0px, rgba(220,245,255,0.03) 3px, transparent 3px, transparent 9px),
    linear-gradient(180deg, #275061 0%, #1a3845 54%, #10242d 100%);
  border-color: #6b99ab;
}
.sts-card.c-neutral {
  background-color: #3b3730;
  background-image:
    repeating-linear-gradient(135deg, rgba(255,245,220,0.03) 0px, rgba(255,245,220,0.03) 3px, transparent 3px, transparent 9px),
    linear-gradient(180deg, #544e44 0%, #3a362f 54%, #26231e 100%);
  border-color: #a39986;
}
.sts-card.c-status {
  background-color: #2b2926;
  background-image: linear-gradient(180deg, #3c3935 0%, #262421 56%, #1a1816 100%);
  border-color: #69635a;
}
.sts-card.c-curse {
  background-color: #1c1016;
  background-image: linear-gradient(180deg, #2d1620 0%, #1a0c13 56%, #0f070b 100%);
  border-color: #782a3b;
  box-shadow: 0 0 12px rgba(120, 32, 52, 0.42), 0 8px 20px rgba(0,0,0,0.9);
}
.sts-card.r-curse .card-banner {
  background: linear-gradient(180deg, #4d1924 0%, #290c13 100%);
  border: 1.8px solid #a8485b; color: #f5d8de;
}
.sts-card.r-curse .card-art-frame { border: 2px solid #8c2e41; box-shadow: inset 0 2px 8px rgba(0,0,0,0.88); }
.sts-card.r-curse .card-type-pill { background: #3b121b; border-color: #b56576; color: #f5dce1; }

/* 內框金屬橫幅＝稀有度（原版白鑞銀灰 / 氧化青銅藍 / 鍛造古金 / 秘儀紫銅） */
.sts-card.r-starter .card-banner, .sts-card.r-common .card-banner {
  background: linear-gradient(180deg, #757068 0%, #4f4b45 60%, #3d3a35 100%);
  border: 1.8px solid #b8b0a0; color: #f7f1e3;
}
.sts-card.r-starter .card-art-frame, .sts-card.r-common .card-art-frame {
  border: 2px solid #9c9486;
  box-shadow: inset 0 2px 8px rgba(0,0,0,0.85);
}
.sts-card.r-starter .card-type-pill, .sts-card.r-common .card-type-pill {
  background: linear-gradient(180deg, #5c574f, #3f3c37); border-color: #b5ad9d; color: #f2ead9;
}

.sts-card.r-uncommon .card-banner {
  background: linear-gradient(180deg, #326b7c 0%, #1f4854 60%, #15343d 100%);
  border: 1.8px solid #82bacc; color: #ebf7fa;
}
.sts-card.r-uncommon .card-art-frame {
  border: 2px solid #6ba6b8;
  box-shadow: inset 0 2px 8px rgba(0,0,0,0.85);
}
.sts-card.r-uncommon .card-type-pill {
  background: linear-gradient(180deg, #2a5d6e, #1a3d4a); border-color: #8bc2d4; color: #e6f4f7;
}

.sts-card.r-rare .card-banner {
  background: linear-gradient(180deg, #b88c35 0%, #7d591a 60%, #5c3f11 100%);
  border: 1.8px solid #ebd07f; color: #fff8de;
}
.sts-card.r-rare .card-art-frame {
  border: 2px solid #d4ad52;
  box-shadow: inset 0 2px 8px rgba(0,0,0,0.85), 0 0 6px rgba(212, 173, 82, 0.25);
}
.sts-card.r-rare .card-type-pill {
  background: linear-gradient(180deg, #9c7426, #694b14); border-color: #edd48a; color: #fff6d6;
}
.sts-card.r-event .card-banner {
  background: linear-gradient(180deg, #6e3f87 0%, #472559 60%, #31173f 100%);
  border: 1.8px solid #c999e0; color: #f5e6fc;
}
.sts-card.r-event .card-art-frame {
  border: 2px solid #b07cc9;
  box-shadow: inset 0 2px 8px rgba(0,0,0,0.85);
}
.sts-card.r-event .card-type-pill {
  background: linear-gradient(180deg, #5e3375, #3c1e4d); border-color: #cfa2e6; color: #f5e6fc;
}

/* 未發現卡牌剪影 */
.sts-card.card-unseen {
  filter: saturate(0.32) brightness(0.7);
  cursor: default !important;
}
.sts-card.card-unseen:hover { transform: none !important; box-shadow: 0 8px 20px rgba(0,0,0,0.88) !important; }
.sts-card.card-unseen .card-body-box { color: #a69984; font-style: italic; }

/* 百科分頁標籤與遺物獎勵預覽（原版石刻分頁） */
.comp-tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
.comp-tab {
  padding: 7px 16px; border-radius: 5px; border: 1.5px solid #695b45;
  background: linear-gradient(180deg, #2d2822, #1d1a16); color: #cfc2aa;
  font-weight: 800; font-size: 0.9rem; font-family: var(--sts-serif); cursor: pointer;
  transition: border-color 0.14s ease, color 0.14s ease;
}
.comp-tab:hover { border-color: #b89858; color: #f5e8cc; }
.comp-tab.active { background: linear-gradient(180deg, #2c5b69, #1b3b45); border-color: #d8b566; color: #f7ecd4; }
.comp-meta-bar {
  display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;
  font-size: 0.84rem; color: #d4c6ab; background: rgba(20, 17, 14, 0.82);
  border: 1px solid rgba(140, 115, 72, 0.35);
  padding: 8px 12px; border-radius: 5px; margin-bottom: 10px;
}
.loot-item-text { display: flex; flex-direction: column; gap: 2px; flex: 1; }
.loot-item-desc { font-size: 0.78rem; font-weight: 600; color: #e2d6be; opacity: 0.92; line-height: 1.3; }

/* 百科大全：主分頁與遺物百科面板 */
.comp-mode-bar { display: flex; gap: 10px; margin-bottom: 14px; border-bottom: 1.5px solid rgba(140, 115, 72, 0.38); padding-bottom: 12px; }
.comp-mode-btn {
  padding: 9px 22px; border-radius: 5px; border: 2px solid #695b45;
  background: linear-gradient(180deg, #2e2923, #1e1a16); color: #cfc2aa;
  font-weight: 900; font-size: 1rem; font-family: var(--sts-serif); cursor: pointer;
}
.comp-mode-btn.active { background: linear-gradient(180deg, #b88c35, #7d591a); border-color: #f0d788; color: #fff8e2; text-shadow: 0 1px 3px #000; }
.relic-tier-sec { margin-bottom: 18px; }
.relic-tier-title {
  font-size: 0.96rem; font-weight: 900; font-family: var(--sts-serif); margin-bottom: 10px; padding: 4px 10px;
  border-left: 4px solid var(--sts-brass-hi); background: rgba(20,17,14,0.72); border-radius: 0 5px 5px 0;
}
.relic-enc-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(235px, 1fr)); gap: 10px; }
.relic-enc-item {
  display: flex; align-items: flex-start; gap: 12px; padding: 11px 13px;
  background: linear-gradient(180deg, rgba(36, 32, 27, 0.92), rgba(24, 21, 18, 0.95));
  border: 1.5px solid #594c39; border-radius: 6px; contain: layout style;
}
.relic-enc-item.unseen { opacity: 0.56; filter: grayscale(0.6); }
.relic-enc-ico { font-size: 1.85rem; line-height: 1; flex-shrink: 0; text-shadow: 0 2px 4px #000; }
.relic-rar-tag { display: inline-block; font-size: 0.7rem; font-weight: 800; padding: 1px 7px; border-radius: 4px; margin-left: 6px; }
.rt-starter { background: #3d3934; color: #e8dfd0; }
.rt-common { background: #524d45; color: #f5eee0; }
.rt-uncommon { background: #265969; color: #e0f1f7; }
.rt-rare { background: #8c661c; color: #fff4cf; }
.rt-event { background: #5a3173; color: #f2e2fa; }
.rt-shop { background: #255748; color: #dcf5ec; }
/* 百科大全：敵人圖鑑卡片 */
.enemy-enc-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(295px, 1fr)); gap: 12px; }
.enemy-enc-item {
  display: flex; align-items: flex-start; gap: 12px; padding: 12px 14px;
  background: linear-gradient(180deg, rgba(36, 32, 27, 0.94), rgba(22, 19, 16, 0.96));
  border: 1.5px solid #594c39; border-radius: 6px; contain: layout style;
}
.enemy-enc-item.unseen { opacity: 0.62; }
.enemy-enc-art {
  width: 78px; height: 78px; flex-shrink: 0; border-radius: 6px;
  background: radial-gradient(circle at 50% 55%, rgba(72,62,48,0.45), rgba(14,12,10,0.94));
  border: 1.5px solid #6b5b44; display: grid; place-items: center; overflow: hidden; padding: 4px;
}
.enemy-enc-art svg { max-width: 68px; max-height: 68px; width: auto; height: auto; }
.enemy-enc-item.unseen .enemy-enc-art svg { filter: brightness(0.14) contrast(1.4); opacity: 0.75; }
.enemy-enc-stats { display: flex; flex-wrap: wrap; gap: 5px; margin: 5px 0; }
.enemy-stat-chip {
  font-size: 0.7rem; font-weight: 800; padding: 1px 7px; border-radius: 4px;
  background: rgba(20, 17, 14, 0.9); border: 1px solid #61533f; color: #e8dcc4;
}
.enemy-tier-tag { display: inline-block; font-size: 0.68rem; font-weight: 800; padding: 1px 7px; border-radius: 4px; margin-left: 6px; }
.et-easy { background: #265436; color: #def5e5; }
.et-hard { background: #7d361b; color: #fae3d4; }
.et-elite { background: #7d2020; color: #fadcd9; }
.et-boss { background: #5a2773; color: #f0dcf7; }
.et-final_boss { background: #6e162e; color: #f5de93; border: 1px solid #d4ad52; }
.map-act2-banner {
  position: sticky; top: 0; z-index: 9; text-align: center; padding: 7px 12px;
  background: linear-gradient(90deg, rgba(64,14,14,0.95), rgba(112,24,42,0.95), rgba(64,14,14,0.95));
  border-bottom: 2px solid #d4ad52; color: #f5de93; font-size: 0.9rem; font-weight: 900; font-family: var(--sts-serif); letter-spacing: 1.5px;
  text-shadow: 0 2px 4px #000;
}
.sts-card.playable {
  box-shadow: 0 0 0 1.5px rgba(108, 206, 219, 0.8), 0 0 13px rgba(84, 186, 204, 0.44), 0 8px 20px rgba(0,0,0,0.88);
}
.sts-card.unplayable { filter: brightness(0.62) saturate(0.7); cursor: not-allowed; }
.hand-fan:not(.is-dragging) .sts-card:hover:not(.unplayable) {
  transform: translate3d(0, -42px, 0) scale3d(1.18, 1.18, 1) rotate(0deg) !important;
  z-index: 90 !important;
  box-shadow: 0 0 0 2px #ebd07f, 0 0 22px rgba(216, 181, 102, 0.65), 0 16px 32px rgba(0,0,0,0.95);
}
.sts-card-static { margin: 0 !important; transform: none !important; cursor: pointer; }
.sts-card-static:hover { transform: translate3d(0, -7px, 0) scale3d(1.05, 1.05, 1) !important; }
.sts-card-drag-ghost { margin: 0 !important; pointer-events: none !important; transition: none !important; will-change: transform; }

.fly-discard {
  position: fixed; width: 90px; height: 126px; border-radius: 8px;
  background: linear-gradient(180deg, #423c34, #211e1a); border: 2px solid #bfa26a;
  pointer-events: none; z-index: 80;
  transition: transform 0.28s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.28s ease, left 0.28s cubic-bezier(0.4, 0, 0.2, 1), top 0.28s cubic-bezier(0.4, 0, 0.2, 1);
}
/* 敵人塞牌展示＋飛入指定牌堆動畫 */
.inject-card-wrap {
  position: fixed; z-index: 89; pointer-events: none;
  display: flex; flex-direction: column; align-items: center; gap: 8px;
  transform: translate3d(-50%, -50%, 0) scale3d(0.35, 0.35, 1); opacity: 0;
  transition: left 0.4s cubic-bezier(0.22, 1, 0.36, 1),
              top 0.4s cubic-bezier(0.22, 1, 0.36, 1),
              transform 0.34s cubic-bezier(0.22, 1, 0.36, 1),
              opacity 0.26s ease;
}
.inject-card-wrap.show { transform: translate3d(-50%, -50%, 0) scale3d(1.05, 1.05, 1); opacity: 1; }
.inject-card-wrap.flying { transform: translate3d(-50%, -50%, 0) scale3d(0.24, 0.24, 1) rotate(18deg); opacity: 0.14; }
.inject-dest-pill {
  padding: 5px 14px; border-radius: 5px; font-size: 0.88rem; font-weight: 900; font-family: var(--sts-serif);
  color: #fcf5e6; text-shadow: 0 1px 4px #000; white-space: nowrap;
  box-shadow: 0 4px 14px rgba(0,0,0,0.85); border: 1.5px solid #e6cf95;
}
.idp-draw    { background: linear-gradient(180deg, #8f5718, #57320c); border-color: #e6be63; }
.idp-discard { background: linear-gradient(180deg, #275c6e, #153642); border-color: #82bacc; }
.idp-hand    { background: linear-gradient(180deg, #6e286b, #4a152a); border-color: #d995c4; }
.idp-burn    { background: linear-gradient(180deg, #9c2525, #5c1313); border-color: #eb9d94; }
/* 回合結束狀態牌反噬傷害動畫 */
.burn-trigger-wrap {
  position: fixed; z-index: 90; pointer-events: none;
  display: flex; flex-direction: column; align-items: center; gap: 8px;
  transform: translate3d(-50%, -50%, 0) scale3d(0.55, 0.55, 1); opacity: 0;
  transition: left 0.36s cubic-bezier(0.22, 1, 0.36, 1),
              top 0.36s cubic-bezier(0.22, 1, 0.36, 1),
              transform 0.3s cubic-bezier(0.22, 1, 0.36, 1),
              opacity 0.24s ease;
}
.burn-trigger-wrap.show { transform: translate3d(-50%, -50%, 0) scale3d(1.05, 1.05, 1); opacity: 1; }
.burn-trigger-wrap.flare { transform: translate3d(-50%, -50%, 0) scale3d(1.16, 1.16, 1); opacity: 1; }
.burn-trigger-wrap.flare .sts-card {
  box-shadow: 0 0 32px rgba(217, 68, 60, 0.92), 0 0 12px rgba(250, 198, 192, 0.85);
  border-color: #e0635a !important;
}
.burn-trigger-wrap.flying { transform: translate3d(-50%, -50%, 0) scale3d(0.22, 0.22, 1) rotate(22deg); opacity: 0.16; }

/* 卡牌消耗／虛無：烈焰焚燒化為餘燼動畫 */
.exhaust-ember-wrap {
  position: fixed; z-index: 91; pointer-events: none;
  transform: translate3d(-50%, -50%, 0);
}
.exhaust-card-shell {
  position: relative; border-radius: 9px; overflow: hidden;
  transform-origin: center center;
  will-change: transform, opacity;
  contain: layout style paint;
  animation: exhaustCharDissolve 0.78s cubic-bezier(0.22, 0.85, 0.36, 1) forwards;
}
.exhaust-card-shell .sts-card { margin: 0 !important; transform: none !important; box-shadow: 0 0 20px rgba(217, 114, 42, 0.75); }
.exhaust-ember-wrap.is-ethereal .exhaust-card-shell .sts-card { box-shadow: 0 0 22px rgba(176, 124, 209, 0.8); }
.exhaust-burn-overlay {
  position: absolute; left: 0; right: 0; top: 0; height: 240%; pointer-events: none; z-index: 5;
  background: linear-gradient(0deg,
    rgba(28, 25, 23, 0.96) 0%,
    rgba(168, 34, 28, 0.88) 26%,
    rgba(224, 118, 38, 0.86) 46%,
    rgba(247, 224, 146, 0.84) 54%,
    transparent 66%);
  will-change: transform, opacity;
  animation: exhaustFlameSweep 0.74s ease-in forwards;
}
.exhaust-ember-wrap.is-ethereal .exhaust-burn-overlay {
  background: linear-gradient(0deg,
    rgba(30, 16, 46, 0.96) 0%,
    rgba(130, 54, 184, 0.88) 26%,
    rgba(204, 126, 224, 0.86) 46%,
    rgba(247, 224, 146, 0.84) 54%,
    transparent 66%);
}
@keyframes exhaustCharDissolve {
  0%   { opacity: 1; transform: scale3d(1,1,1) translate3d(0,0,0) rotate(0deg); }
  20%  { opacity: 1; transform: scale3d(1.05,1.05,1) translate3d(0,-6px,0) rotate(-1.6deg); }
  55%  { opacity: 0.78; transform: scale3d(0.96,0.92,1) translate3d(0,-20px,0) rotate(1.4deg); }
  100% { opacity: 0; transform: scale3d(0.76,0.68,1) translate3d(0,-48px,0) rotate(2.8deg); }
}
@keyframes exhaustFlameSweep {
  0%   { transform: translate3d(0, 0%, 0); opacity: 0; }
  16%  { opacity: 0.92; }
  75%  { transform: translate3d(0, -48%, 0); opacity: 0.95; }
  100% { transform: translate3d(0, -60%, 0); opacity: 0; }
}
#exhaust-fx-canvas {
  position: fixed; inset: 0; width: 100%; height: 100%;
  pointer-events: none; z-index: 92; contain: strict; transform: translateZ(0);
}
/* 卡牌底部詞條（消耗／虛無：暗古金色） */
.card-kw-line {
  margin-top: 3px; color: #dfc073; font-size: 0.9em; font-weight: 800; letter-spacing: 0.02em;
}

.card-orb {
  position: absolute; top: -10px; left: -10px;
  width: 34px; height: 34px; border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #f7e4ad, #c47e27 65%, #5c2a0c);
  border: 2.5px solid #e8cf8e;
  box-shadow: 0 0 0 1.5px #211509, 0 3px 6px rgba(0,0,0,0.82);
  color: #fffaf0; font-weight: 900; font-family: var(--sts-serif); font-size: 1.05rem;
  display: grid; place-items: center; text-shadow: 0 1px 3px #000, -1px -1px 0 #2e1405, 1px 1px 0 #2e1405; z-index: 4;
}
.card-banner {
  background: rgba(24, 20, 16, 0.84); border: 1.5px solid rgba(212,188,136,0.42);
  border-radius: 4px; padding: 3px 4px 3px 18px; text-align: center;
  font-size: 0.8rem; font-weight: 900; font-family: var(--sts-serif); color: #f6efe0;
  text-shadow: 0 1px 3px #000;
  box-shadow: inset 0 1px 0 rgba(255,248,224,0.25), 0 2px 4px rgba(0,0,0,0.55);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.card-upgraded .card-banner, .card-upgraded .card-orb { color: #8ee094; }
.sts-card.card-upgraded { border-color: #70be81; }
.card-art-frame {
  height: var(--art-h); border-radius: 4px; background: #120f0d;
  border: 2px solid rgba(186,162,118,0.45); display: grid; place-items: center;
  position: relative; margin: 4px 0; overflow: visible; flex-shrink: 0;
}
.card-art-clip {
  position: relative; width: 100%; height: 100%; min-width: 0; min-height: 0;
  border-radius: 2px; overflow: hidden; display: grid; place-items: center;
}
.card-art-clip svg, .card-art-clip img { width: 100%; height: 100%; display: block; }
.card-art-gif-wrap {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  padding: 1px 2px 5px; box-sizing: border-box; overflow: hidden;
  background: radial-gradient(circle at 60% 58%, rgba(255,152,77,0.34), rgba(78,36,32,0.88) 46%, #150e1e 100%);
}
.card-art-gif-wrap img {
  width: 100%; height: 100%; max-width: 100%; max-height: 100%; min-width: 0; min-height: 0;
  object-fit: contain; object-position: center;
  pointer-events: none; user-select: none; -webkit-user-drag: none;
}
.card-type-pill {
  position: absolute; bottom: -8px; left: 50%; transform: translateX(-50%);
  background: #423e38; border: 1.2px solid #b8af9e; color: #f0e8d6;
  font-size: 0.64rem; font-weight: 800; font-family: var(--sts-serif); line-height: 1.15; padding: 1px 10px;
  border-radius: 3px 3px 8px 8px;
  box-shadow: 0 2px 5px rgba(0,0,0,0.75);
  white-space: nowrap; z-index: 3;
}
.card-body-box {
  flex: 1;
  background: linear-gradient(180deg, rgba(24, 21, 18, 0.84) 0%, rgba(15, 13, 11, 0.92) 100%);
  border: 1px solid rgba(201, 174, 120, 0.2);
  border-radius: 4px;
  padding: 10px 6px 4px; display: flex; align-items: safe center; justify-content: center;
  overflow: hidden; min-height: 0;
  -webkit-text-size-adjust: 100%; text-size-adjust: 100%;
}
.card-body-text {
  width: 100%; text-align: center; font-size: 0.75rem; line-height: 1.38;
  color: #efe6d5; font-weight: 600; word-break: normal; overflow-wrap: break-word;
  text-shadow: 0 1px 2px rgba(0,0,0,0.85);
}
.card-body-box.card-text-scroll { align-items: flex-start; overflow-y: auto; scrollbar-width: thin; }

/* ==================== 5. 原版「好好搜刮！」捲軸獎勵畫面 ==================== */
.loot-backdrop {
  position: absolute; inset: 0; background: rgba(8, 7, 6, 0.72);
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  z-index: 25; padding-top: 30px;
}
.loot-ribbon {
  position: relative; z-index: 3; margin-bottom: -16px;
  min-width: 340px; padding: 11px 52px; text-align: center;
  background: linear-gradient(180deg, #c2b294 0%, #9e8f73 100%);
  border: 2px solid #594e3b; border-radius: 16px / 9px;
  box-shadow: inset 0 1px 0 rgba(255,248,225,0.4), 0 8px 22px rgba(0,0,0,0.78);
  font-size: 1.55rem; font-weight: 900; font-family: var(--sts-serif); letter-spacing: 3px; color: #fff8e7;
  text-shadow: 0 2px 6px #000;
}
.loot-ribbon::before, .loot-ribbon::after {
  content: ''; position: absolute; top: 10px; width: 46px; height: 34px; z-index: -1;
  background: linear-gradient(180deg, #8a7c62, #695d48);
  border: 2px solid #473f31;
}
.loot-ribbon::before { left: -34px; border-radius: 6px 0 0 18px; transform: skewY(8deg); }
.loot-ribbon::after  { right: -34px; border-radius: 0 6px 18px 0; transform: skewY(-8deg); }

.loot-box {
  width: min(350px, 86vw); min-height: 330px; padding: 38px 22px 28px;
  background: linear-gradient(180deg, #2d373c 0%, #232c30 85%, #1c2428 100%);
  border: 2px solid #5c513e; border-radius: 5px 5px 10px 10px;
  box-shadow: inset 0 0 26px rgba(0,0,0,0.5), 0 18px 50px rgba(0,0,0,0.92);
  display: flex; flex-direction: column; gap: 12px;
  contain: layout style; animation: stsPopIn 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}
.loot-item-btn {
  width: 100%; display: flex; align-items: center; gap: 14px;
  padding: 13px 16px; border-radius: 5px; cursor: pointer;
  background: linear-gradient(180deg, #54646b 0%, #414f56 100%);
  border: 1.5px solid #7c8d94; color: #f6efe0;
  font-size: 1rem; font-weight: 800; text-align: left; text-shadow: 0 1px 3px #000;
  box-shadow: inset 0 1px 0 rgba(255,248,225,0.16), 0 3px 10px rgba(0,0,0,0.5);
  transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease;
}
.loot-item-btn:hover { background: linear-gradient(180deg, #647780, #4d5e66); border-color: #e8c76e; transform: translate3d(3px, 0, 0); }
.loot-item-ico { font-size: 1.45rem; width: 32px; text-align: center; flex-shrink: 0; }

/* 右下紅色彎箭頭按鈕 (略過獎勵 / 前進) */
.loot-skip-arrow {
  position: fixed; right: 54px; bottom: 88px; z-index: 40;
  padding: 15px 38px 15px 30px; font-size: 1.15rem; font-weight: 900; font-family: var(--sts-serif); letter-spacing: 2.5px;
  color: #f6e7c4; text-shadow: 0 2px 5px #000; cursor: pointer;
  background: linear-gradient(180deg, #962828 0%, #661717 100%);
  border: 2.5px solid #c9a456;
  border-radius: 32px 46px 46px 14px;
  box-shadow: inset 0 1px 0 rgba(255,244,214,0.25), 0 8px 24px rgba(0,0,0,0.82);
  transition: transform 0.14s ease, border-color 0.14s ease;
}
.loot-skip-arrow.proceed {
  background: linear-gradient(180deg, #2b606e 0%, #1a404a 100%);
}
.loot-skip-arrow:hover { transform: scale3d(1.06, 1.06, 1); border-color: #f0d788; }
.loot-tip {
  position: fixed; bottom: 26px; left: 50%; transform: translateX(-50%);
  font-size: 0.9rem; color: #c7bba4; text-shadow: 0 1px 4px #000; z-index: 30;
  text-align: center; width: 90vw;
}

/* 寶箱物件畫面 */
#chest-stage-btn {
  position: absolute; right: 22%; bottom: 30%; z-index: 20;
  background: transparent; border: none; cursor: pointer;
  transition: transform 0.18s ease; animation: nodePulse 2s infinite;
}
#chest-stage-btn:hover { transform: scale3d(1.12, 1.12, 1); }

/* ==================== 其他房間面板（原版石刻鍛鐵面板） ==================== */
.room-center {
  position: absolute; inset: 46px 0 0 0;
  display: flex; flex-direction: column; align-items: center; justify-content: flex-start;
  padding: 20px; overflow-y: auto; z-index: 20;
}
.sts-panel {
  width: min(860px, 94vw); margin: auto 0;
  background: linear-gradient(180deg, rgba(38, 34, 29, 0.96) 0%, rgba(22, 19, 16, 0.98) 100%);
  border: 2.5px solid var(--sts-brass); border-radius: 7px; padding: 26px 28px;
  box-shadow: inset 0 0 0 1px rgba(239,224,188,0.14), 0 20px 54px rgba(0,0,0,0.9);
  text-align: center; animation: stsPopIn 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}
.sts-panel h2 { font-size: 1.65rem; font-family: var(--sts-serif); letter-spacing: 2px; color: #e8c76e; margin-bottom: 8px; text-shadow: 0 2px 6px #000; }
.card-pick-row { display: flex; gap: 18px; flex-wrap: wrap; justify-content: center; margin: 20px 0; }
.action-btn {
  padding: 10px 24px; border-radius: 5px; border: 2px solid #75654a;
  background: linear-gradient(180deg, #322d26 0%, #201d18 100%);
  color: #f4ebd8; font-weight: 800; font-size: 0.95rem; font-family: var(--sts-serif); letter-spacing: 0.8px;
  cursor: pointer; text-shadow: 0 1px 3px #000;
  box-shadow: inset 0 1px 0 rgba(255,244,218,0.14), 0 4px 10px rgba(0,0,0,0.58);
  transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease;
}
.action-btn:hover:not(:disabled) { border-color: #e8c76e; background: linear-gradient(180deg, #403930 0%, #2a251e 100%); transform: translate3d(0, -2px, 0); }
.action-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.action-btn.primary { background: linear-gradient(180deg, #2c5f6e 0%, #1a3e48 100%); border-color: #c9a456; color: #faf0d8; }
.action-btn.primary:hover:not(:disabled) { background: linear-gradient(180deg, #367385 0%, #214e5b 100%); border-color: #f0d788; }
.action-btn.danger { background: linear-gradient(180deg, #8f2626 0%, #5c1515 100%); border-color: #c97c6b; color: #fae8e3; }
.action-btn.danger:hover:not(:disabled) { background: linear-gradient(180deg, #a82e2e 0%, #701a1a 100%); border-color: #ebb2a4; }

/* ==================== 原版尖塔編織地毯商店排版（全裝置一頁式等比縮放） ==================== */
.shop-stage {
  position: absolute; inset: 46px 0 0 0; z-index: 20;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  padding: 6px 14px 8px; overflow: hidden;
}
.shop-up-floating {
  position: fixed; right: max(12px, var(--safe-r)); bottom: calc(12px + var(--safe-b)); z-index: 42;
  padding: 6px 13px; font-size: 0.82rem; box-shadow: 0 6px 16px rgba(0,0,0,0.75);
}
.shop-fit-shell {
  position: relative; flex-shrink: 0; overflow: visible; margin: auto 0;
  animation: stsPopIn 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}
.shop-carpet {
  position: relative; width: 920px; margin: 0;
  padding: 18px 24px 20px;
  transform-origin: top left;
  background-color: #4b5947;
  background-image:
    radial-gradient(ellipse at 25% 20%, rgba(255,246,214,0.09), transparent 60%),
    repeating-linear-gradient(135deg, rgba(176, 152, 88, 0.14) 0px, rgba(176, 152, 88, 0.14) 9px, transparent 9px, transparent 30px),
    repeating-linear-gradient(45deg, rgba(24, 32, 22, 0.14) 0px, rgba(24, 32, 22, 0.14) 4px, transparent 4px, transparent 22px),
    linear-gradient(180deg, #566450 0%, #43503e 54%, #364132 100%);
  border: 3px solid #2c3528; border-radius: 5px;
  box-shadow: inset 0 0 0 2px rgba(206, 178, 108, 0.34), inset 0 0 46px rgba(14, 19, 12, 0.64), 0 22px 58px rgba(0, 0, 0, 0.92);
  contain: layout style;
}
.shop-not-for-sale {
  position: absolute; right: -22px; top: 34%; transform: rotate(90deg);
  background: linear-gradient(180deg, #e7decb, #cbbda3); color: #544a39;
  font-size: 0.66rem; font-weight: 900; font-family: var(--sts-serif); letter-spacing: 1.5px;
  padding: 4px 10px; border-radius: 2px; border: 1px solid #82755e;
  box-shadow: 0 4px 10px rgba(0,0,0,0.45); pointer-events: none;
}
.shop-row-top {
  display: grid; grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px; justify-items: center; align-items: end;
  margin-bottom: 16px;
}
.shop-row-bot {
  display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 2.2fr) minmax(0, 1.15fr);
  gap: 16px; align-items: end;
}
.shop-colorless-wrap {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px; justify-items: center; align-items: end;
}
.shop-mid-rack {
  display: flex; flex-direction: column; justify-content: space-between;
  gap: 14px; align-items: center; height: 100%; padding: 6px 4px 2px;
}
.shop-icon-row {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px; width: 100%; justify-items: center;
}
.shop-card-slot {
  display: flex; flex-direction: column; align-items: center; gap: 7px; width: 100%; position: relative;
}
.shop-sale-tag {
  position: absolute; top: -8px; right: 2px; z-index: 12; pointer-events: none;
  padding: 2px 9px; border-radius: 3px; transform: rotate(10deg);
  background: linear-gradient(180deg, #b5302a 0%, #7d1916 100%);
  border: 1.6px solid #ebd07f; color: #fff7dc;
  font-size: 0.72rem; font-weight: 900; font-family: var(--sts-serif); letter-spacing: 0.8px;
  text-shadow: 0 1px 3px #000;
  box-shadow: 0 4px 12px rgba(0,0,0,0.82);
}
.shop-price-btn.is-sale {
  background: linear-gradient(180deg, rgba(135,30,28,0.94), rgba(82,16,16,0.96));
  border-color: #ebd07f;
}
.shop-orig-price {
  text-decoration: line-through; color: #c7bba4; opacity: 0.72; font-size: 0.76rem; margin-right: 2px;
}
.shop-sale-price {
  color: #84d98b; font-weight: 900; text-shadow: 0 1px 3px #000;
}
.shop-card-slot .sts-card { width: 138px; height: 194px; }
.shop-card-slot .card-art-frame { height: 68px; }
.shop-card-slot.sold { opacity: 0.34; pointer-events: none; }
.shop-sold-placeholder {
  width: 138px; height: 194px; border-radius: 8px;
  border: 2px dashed rgba(212, 198, 168, 0.28); background: rgba(18, 22, 16, 0.32);
  display: grid; place-items: center; font-size: 0.88rem; font-weight: 900; font-family: var(--sts-serif); color: rgba(226,216,192,0.52);
}
.shop-goods-item {
  display: flex; flex-direction: column; align-items: center; gap: 6px;
}
.shop-goods-btn {
  width: 56px; height: 56px; border-radius: 8px; border: 2px solid transparent;
  background: rgba(18, 22, 16, 0.28); cursor: pointer;
  display: grid; place-items: center; font-size: 2.25rem; line-height: 1;
  transition: transform 0.14s ease, background-color 0.14s ease, border-color 0.14s ease;
  text-shadow: 0 4px 6px rgba(0,0,0,0.72);
}
.shop-goods-btn svg { width: 42px; height: 42px; }
.shop-goods-btn:hover:not(:disabled):not(.cant-buy) { transform: scale3d(1.14, 1.14, 1); background: rgba(216,181,102,0.16); border-color: rgba(216,181,102,0.62); }
.shop-goods-btn:disabled, .shop-goods-btn.cant-buy { opacity: 0.45; filter: grayscale(0.55); }
.shop-goods-btn:disabled { cursor: not-allowed; }
.shop-goods-btn.cant-buy { cursor: pointer; }
.shop-price-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  padding: 3px 11px; border-radius: 4px;
  background: rgba(24, 20, 16, 0.84); border: 1.5px solid rgba(196, 160, 84, 0.72);
  color: #f6e7c4; font-size: 0.88rem; font-weight: 900; cursor: pointer;
  text-shadow: 0 1px 3px #000; transition: transform 0.12s ease, background-color 0.12s ease, border-color 0.12s ease;
  white-space: nowrap;
}
.shop-price-btn:hover:not(:disabled):not(.cant-afford) { transform: scale3d(1.07, 1.07, 1); background: rgba(138, 86, 26, 0.9); border-color: #f0d788; }
.shop-price-btn.cant-afford { color: #e88078; border-color: rgba(204, 76, 68, 0.62); opacity: 0.78; }
.shop-price-btn:disabled { opacity: 0.55; cursor: not-allowed; }

/* 右下卡牌移除服務牌匾（原版石刻牌匾） */
.shop-remove-slot { display: flex; flex-direction: column; align-items: center; gap: 7px; }
.shop-remove-placard {
  width: 138px; height: 194px; border-radius: 7px; padding: 10px 8px;
  background: linear-gradient(180deg, #6e6c67 0%, #52504c 55%, #3d3c38 100%);
  border: 3px solid #292724; cursor: pointer;
  box-shadow: inset 0 1px 0 rgba(255,248,228,0.28), 0 8px 20px rgba(0,0,0,0.75);
  display: flex; flex-direction: column; align-items: center; justify-content: space-between;
  transition: transform 0.15s ease, box-shadow 0.15s ease; position: relative;
}
.shop-remove-placard:hover:not(:disabled):not(.cant-buy) { transform: translate3d(0, -6px, 0) scale3d(1.04, 1.04, 1); box-shadow: 0 0 18px rgba(216,181,102,0.52), 0 12px 26px rgba(0,0,0,0.85); }
.shop-remove-placard:disabled, .shop-remove-placard.cant-buy { opacity: 0.52; filter: grayscale(0.45); }
.shop-remove-placard:disabled { cursor: not-allowed; }
.shop-remove-placard.cant-buy { cursor: pointer; }
/* 商店商品長按資訊面板（即時金額與購買鈕） */
.shop-inspect-wallet {
  display: flex; align-items: center; justify-content: center; gap: 18px; flex-wrap: wrap;
  padding: 9px 18px; border-radius: 6px;
  background: linear-gradient(180deg, rgba(24, 21, 18, 0.92), rgba(15, 13, 11, 0.96));
  border: 1.5px solid var(--sts-brass);
  box-shadow: inset 0 1px 0 rgba(239, 224, 188, 0.12), 0 4px 12px rgba(0,0,0,0.65);
  font-size: 0.96rem; font-weight: 800; color: var(--sts-ivory);
}
.shop-inspect-wallet .siw-gold { color: #ebd07f; font-size: 1.08rem; font-family: var(--sts-serif); }
.shop-inspect-wallet .siw-price { color: #f6e7c4; font-size: 1.04rem; font-family: var(--sts-serif); }
.shop-inspect-wallet .siw-short { color: #e88078; font-size: 0.84rem; font-weight: 800; }
.shop-inspect-goods-card {
  display: flex; align-items: center; gap: 18px; max-width: 560px; width: 100%;
  padding: 16px 20px; border-radius: 7px; text-align: left;
  background: linear-gradient(180deg, rgba(44, 52, 56, 0.94), rgba(26, 31, 34, 0.98));
  border: 2px solid var(--sts-brass);
  box-shadow: inset 0 0 0 1px rgba(239,224,188,0.14), 0 10px 26px rgba(0,0,0,0.82);
}
.shop-inspect-ico {
  width: 72px; height: 72px; flex-shrink: 0; border-radius: 8px;
  display: grid; place-items: center; font-size: 3rem; line-height: 1;
  background: radial-gradient(circle at 50% 45%, rgba(74, 64, 48, 0.48), rgba(16, 14, 12, 0.92));
  border: 1.5px solid #756347;
}
.shop-inspect-ico svg { width: 54px; height: 54px; }
.shop-inspect-meta { display: flex; flex-direction: column; gap: 6px; flex: 1; min-width: 0; }
.shop-inspect-name {
  font-size: 1.18rem; font-weight: 900; font-family: var(--sts-serif); color: #ebd07f;
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
}
.shop-inspect-desc { font-size: 0.92rem; line-height: 1.55; color: var(--sts-ivory); }
.shop-inspect-actions {
  display: flex; align-items: center; justify-content: center; gap: 14px; flex-wrap: wrap;
}
.shop-inspect-tip { font-size: 0.76rem; color: var(--sts-muted); }
.srp-title {
  font-size: 0.9rem; font-weight: 900; font-family: var(--sts-serif); color: #f6e7c4; text-align: center; line-height: 1.25;
  text-shadow: 0 2px 4px #000;
}
.srp-sub { font-size: 0.7rem; font-weight: 800; color: #e0d6c2; opacity: 0.9; }
.shop-leave-ribbon {
  position: fixed; left: 0; bottom: calc(18px + var(--safe-b)); z-index: 35;
  padding: 11px 34px 11px 24px; font-size: 1.08rem; font-weight: 900; font-family: var(--sts-serif); letter-spacing: 3px;
  color: #f6e7c4; text-shadow: 0 2px 5px #000; cursor: pointer;
  background: linear-gradient(180deg, #872626 0%, #591616 100%);
  border: 2.5px solid #c9a456; border-left: none; border-radius: 0 22px 22px 0;
  box-shadow: inset 0 1px 0 rgba(255,244,214,0.24), 0 6px 20px rgba(0,0,0,0.82);
  transition: transform 0.14s ease, border-color 0.14s ease;
}
.shop-leave-ribbon:hover { transform: translate3d(4px, 0, 0); border-color: #f0d788; }
/* 商店地毯內一律保留桌面標準卡牌比例，交由 fitShopCarpet() 整面等比縮放為單頁 */
.shop-carpet .shop-card-slot .sts-card {
  width: 138px; height: 194px; padding: 7px; border-radius: 9px; border-width: 3px;
}
.shop-carpet .shop-card-slot .card-orb {
  width: 32px; height: 32px; font-size: 1rem; top: -9px; left: -9px; border-width: 2.5px;
}
.shop-carpet .shop-card-slot .card-banner {
  font-size: 0.78rem; padding: 3px 4px 3px 17px; letter-spacing: 0;
}
.shop-carpet .shop-card-slot .card-art-frame { height: 66px; margin: 4px 0; }
.shop-carpet .shop-card-slot .card-type-pill { font-size: 0.62rem; padding: 1px 8px; bottom: -8px; }
.shop-carpet .shop-card-slot .card-body-box { padding: 10px 5px 4px; }
.shop-carpet .shop-card-slot .card-body-text { font-size: 0.72rem; line-height: 1.32; }
.shop-carpet .shop-card-slot .card-kw-line { margin-top: 3px; }
/* ==================== 事件雙欄 CG 面板（原版古書卷軸框） ==================== */
.event-book-panel {
  width: min(920px, 95vw); margin: auto 0;
  background: linear-gradient(180deg, rgba(40, 35, 30, 0.97) 0%, rgba(22, 19, 16, 0.98) 100%);
  border: 2.5px solid #826d4b; border-radius: 7px; padding: 22px 26px 24px;
  box-shadow: inset 0 0 0 1px rgba(239,224,188,0.14), inset 0 0 32px rgba(0,0,0,0.55), 0 22px 60px rgba(0,0,0,0.92);
  text-align: left; position: relative; contain: layout style;
  animation: stsPopIn 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}
.event-header-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding-bottom: 12px; margin-bottom: 18px; border-bottom: 1.5px solid rgba(186, 154, 98, 0.38);
}
.event-header-bar h2 {
  font-size: 1.65rem; color: #e8c76e; margin: 0; letter-spacing: 2px;
  font-family: var(--sts-serif);
  text-shadow: 0 2px 8px #000;
}
.event-body-grid {
  display: grid; grid-template-columns: 330px 1fr; gap: 24px; align-items: start;
}
@media (max-width: 820px) and (min-height: 541px) { .event-body-grid { grid-template-columns: 1fr; } }
.ev-cg-frame {
  width: 100%; aspect-ratio: 34 / 27; border-radius: 5px; overflow: hidden;
  border: 3px solid #7d6847; background: #0d0b09;
  box-shadow: inset 0 0 24px rgba(0,0,0,0.88), 0 10px 26px rgba(0,0,0,0.82);
  position: relative;
}
.ev-cg-frame::after {
  content: ''; position: absolute; inset: 0; pointer-events: none;
  box-shadow: inset 0 0 26px rgba(0,0,0,0.72);
}
.ev-choice-preview-tag {
  display: inline-block; margin-left: 8px; padding: 1px 7px; border-radius: 4px;
  font-size: 0.72rem; font-weight: 800; color: #f5de93;
  background: rgba(138, 86, 26, 0.48); border: 1px solid rgba(216, 181, 102, 0.6);
}
.ev-preview-hint {
  margin-top: 8px; padding: 4px 10px; border-radius: 4px;
  background: rgba(138, 86, 26, 0.22); border-left: 3px solid #d8b566;
  color: #f0d788; font-size: 0.82rem; font-weight: 800; line-height: 1.4;
}
.ev-curse-cost { margin-top: 3px; color: #eda39a; font-size: 0.83em; line-height: 1.3; }
.ev-reward-cards {
  display: flex; flex-wrap: wrap; gap: 14px; align-items: center;
  margin: 12px 0 16px; padding: 12px; border-radius: 6px;
  background: rgba(16, 14, 12, 0.72); border: 1px solid rgba(154, 134, 98, 0.34);
}
#ev-hover-card-pop {
  display: none; position: fixed; z-index: 94; pointer-events: none;
  flex-direction: column; align-items: center; gap: 6px;
  padding: 10px 12px; border-radius: 7px;
  background: linear-gradient(180deg, var(--sts-panel-top), var(--sts-panel-bot));
  border: 2px solid #c9a456;
  box-shadow: 0 14px 36px rgba(0,0,0,0.92);
}
#ev-hover-card-pop.show { display: flex; }

/* ==================== 彈窗 (牌組 / 選牌 / 設定 — 原版石刻鐵框) ==================== */
.modal-bg {
  display: none; position: fixed; inset: 0; background: rgba(8, 7, 6, 0.86);
  z-index: 95; align-items: center; justify-content: center; padding: 24px;
}
.modal-bg.open { display: flex; animation: stsScreenFade 0.16s ease-out; }
.modal-bg.open .modal-inner, .modal-bg.open .settings-box { animation: stsPopIn 0.2s cubic-bezier(0.22, 1, 0.36, 1); }
.modal-inner {
  width: min(920px, 94vw); max-height: 84vh; overflow-y: auto;
  background: linear-gradient(180deg, var(--sts-panel-top) 0%, var(--sts-panel-bot) 100%);
  border: 2px solid var(--sts-brass); border-radius: 7px; padding: 22px;
  box-shadow: inset 0 0 0 1px rgba(239,224,188,0.14), 0 22px 58px rgba(0,0,0,0.92);
  touch-action: pan-y; contain: layout style;
}
.settings-box {
  width: min(400px, 90vw);
  background: linear-gradient(180deg, var(--sts-slate-top) 0%, var(--sts-slate-bot) 100%);
  border: 2.5px solid var(--sts-brass); border-radius: 7px; padding: 24px;
  display: flex; flex-direction: column; gap: 12px; text-align: center;
  box-shadow: inset 0 0 0 1px rgba(239,224,188,0.14), 0 20px 55px rgba(0,0,0,0.92);
}
.settings-audio-box {
  background: rgba(18, 16, 14, 0.72); border: 1.5px solid #594c38;
  border-radius: 6px; padding: 10px 14px; text-align: left;
  display: flex; flex-direction: column; gap: 8px;
}
.settings-audio-head {
  display: flex; align-items: center; justify-content: space-between;
  font-size: 0.9rem; font-weight: 800; color: var(--sts-ivory);
}
.settings-audio-val {
  color: #e8c76e; font-weight: 900; font-variant-numeric: tabular-nums; min-width: 44px; text-align: right;
}
.settings-audio-ctrl {
  display: flex; align-items: center; gap: 10px;
}
.settings-mute-btn {
  width: 34px; height: 32px; border-radius: 5px; flex-shrink: 0;
  background: #28231d; border: 1.5px solid #6b5b44; color: var(--sts-ivory);
  font-size: 1.05rem; cursor: pointer; display: grid; place-items: center;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}
.settings-mute-btn:hover { border-color: #e8c76e; background: #383129; }
.settings-mute-btn.muted { border-color: #c24b44; color: #f0b2ab; background: rgba(110, 26, 24, 0.52); }
.bgm-slider {
  flex: 1; height: 6px; accent-color: #c9a456; cursor: pointer;
}
.settings-bgm-now {
  font-size: 0.74rem; color: var(--sts-muted); font-weight: 700;
}

/* ==================== 0. 遊戲主頁 (原版暮色尖塔主選單) ==================== */
#scr-home {
  background: radial-gradient(ellipse at 60% 34%, #2d2633 0%, #19161e 50%, #0b090c 100%);
}
.home-bg-svg { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.home-title-box {
  position: absolute; top: 13%; left: 50%; transform: translateX(-50%);
  text-align: center; z-index: 15; pointer-events: none;
}
.home-logo {
  font-size: clamp(3rem, 7.2vw, 5.5rem); font-weight: 900; font-family: var(--sts-serif); letter-spacing: 8px;
  line-height: 1.04;
  background: linear-gradient(180deg, #faf0d2 0%, #d9b259 46%, #8f631e 100%);
  -webkit-background-clip: text; color: transparent;
  filter: drop-shadow(0 5px 12px rgba(0,0,0,0.92));
}
.home-subtitle {
  margin-top: 8px; font-size: 1.25rem; font-weight: 800; font-family: var(--sts-serif); letter-spacing: 9px;
  color: #d9cbb3; text-shadow: 0 2px 10px #000;
}
.home-menu {
  position: absolute; left: 7%; bottom: 11%; z-index: 25;
  display: flex; flex-direction: column; gap: 8px; min-width: 280px;
  max-height: calc(100dvh - 64px); overflow-x: hidden; overflow-y: auto;
}
.home-menu-btn {
  --home-button-inset: 22px;
  background: linear-gradient(90deg, rgba(24, 20, 17, 0.78) 0%, rgba(24, 20, 17, 0.12) 100%);
  border: none; border-left: 3px solid transparent;
  padding: 11px var(--home-button-inset); text-align: left; cursor: pointer; flex-shrink: 0;
  color: #e6dac3; font-size: 1.32rem; font-weight: 900; font-family: var(--sts-serif); letter-spacing: 2.5px;
  text-shadow: 0 2px 8px #000; border-radius: 0 5px 5px 0;
  transition: padding-left 0.14s ease, color 0.14s ease, border-color 0.14s ease, background 0.14s ease;
  display: flex; flex-direction: column; gap: 2px;
}
.home-menu-btn:hover {
  color: #f0d788; border-left-color: #d8b566;
  background: linear-gradient(90deg, rgba(196, 154, 66, 0.22) 0%, transparent 100%);
  padding-left: calc(var(--home-button-inset) + 10px);
}
.home-menu-btn.continue-item {
  border-left-color: #c9a456; color: #f5e2b5;
  background: linear-gradient(90deg, rgba(44, 94, 108, 0.42) 0%, rgba(24, 20, 17, 0.12) 100%);
}
.home-menu-btn.continue-item:hover {
  color: #fff3c7; border-left-color: #f0d788;
  background: linear-gradient(90deg, rgba(196, 154, 66, 0.28) 0%, transparent 100%);
}
.home-save-meta { font-size: 0.8rem; font-weight: 600; font-family: var(--sts-sans); color: #b8aa93; letter-spacing: 0.5px; }
.home-version {
  position: fixed; right: 20px; bottom: 14px; font-size: 0.78rem; font-family: var(--sts-serif);
  color: rgba(186, 172, 146, 0.52); letter-spacing: 1.5px; z-index: 15;
}

/* ==================== 鍛造預覽與牌組升級對比 ==================== */
.upgrade-compare-stage {
  display: flex; flex-direction: column; align-items: center; gap: 18px; padding: 12px 0 6px;
}
.upgrade-compare-cards {
  display: flex; align-items: center; justify-content: center; gap: 28px; flex-wrap: wrap;
}
.upgrade-arrow {
  font-size: 2.5rem; font-weight: 900; color: #e8c76e;
  text-shadow: 0 2px 10px rgba(0,0,0,0.85);
}
.upgrade-slot-label {
  text-align: center; font-size: 0.85rem; font-weight: 800; font-family: var(--sts-serif); margin-bottom: 8px; color: var(--sts-muted);
}
.upgrade-slot-label.after { color: #84d98b; }
.upgrade-diff-badge {
  padding: 6px 16px; border-radius: 5px;
  background: rgba(46, 108, 62, 0.22); border: 1.5px solid #6eb875;
  color: #a4e0a8; font-size: 0.92rem; font-weight: 800;
}
.modal-footer-bar {
  display: none; margin-top: 14px; padding-top: 14px;
  border-top: 1.5px solid rgba(140, 115, 72, 0.38);
  align-items: center; justify-content: center; gap: 16px; flex-wrap: wrap;
}
.modal-footer-bar.show { display: flex; }
.upgrade-toggle-label {
  display: inline-flex; align-items: center; gap: 10px; cursor: pointer;
  padding: 8px 18px; border-radius: 5px;
  background: linear-gradient(180deg, #2d2822, #1c1915); border: 1.5px solid #826d4b;
  font-size: 0.95rem; font-weight: 800; font-family: var(--sts-serif); color: #efe5d2;
  transition: border-color 0.14s ease, color 0.14s ease;
}
.upgrade-toggle-label:hover { border-color: #e8c76e; color: #f5de93; }
.upgrade-toggle-label input { width: 18px; height: 18px; accent-color: #6eb875; cursor: pointer; }
.upgrade-pair-box {
  display: flex; align-items: center; gap: 10px; padding: 12px 14px;
  background: rgba(20, 17, 14, 0.8); border: 1.5px solid #594c38; border-radius: 6px;
}
.upgrade-pair-arrow { font-size: 1.4rem; font-weight: 900; color: #84d98b; }
.already-up-tag {
  font-size: 0.8rem; font-weight: 800; color: #84d98b; text-align: center;
  padding: 6px 10px; border-radius: 5px; background: rgba(46, 108, 62, 0.18);
  border: 1px solid rgba(110, 184, 117, 0.45);
}

/* ==================== 終極層疊保護：平板與手機橫屏完整覆蓋（置於所有桌面基準規則之後） ==================== */
@media (max-width: 1200px), (max-height: 760px) {
  .sts-card { padding: 5px; border-width: 2.4px; }
  .card-orb { width: 25px; height: 25px; font-size: 0.84rem; top: -7px; left: -7px; border-width: 2px; }
  .card-banner { font-size: 0.68rem; padding: 2px 3px 2px 13px; letter-spacing: -0.2px; }
  .card-art-frame { margin: 3px 0; }
  .card-type-pill { font-size: 0.56rem; padding: 1px 7px; bottom: -7px; }
  .card-body-box { padding: 9px 4px 4px; }
  .card-body-text { font-size: 0.63rem; line-height: 1.24; }
  .card-kw-line { margin-top: 2px; }
}
@media (max-width: 760px) {
  .card-orb { width: 22px; height: 22px; font-size: 0.74rem; top: -6px; left: -6px; border-width: 1.8px; }
  .card-banner { font-size: 0.62rem; padding: 1.5px 2px 1.5px 11px; letter-spacing: -0.3px; }
  .card-type-pill { font-size: 0.52rem; padding: 1px 6px; bottom: -6px; }
  .card-body-box { padding: 8px 3px 3px; }
  .card-body-text { font-size: 0.56rem; line-height: 1.18; }
  .card-kw-line { margin-top: 2px; }
}
@media (max-height: 540px) {
  /* 1. 手機橫屏手牌與一般卡牌字體（徹底解決說明字太大、被類型標籤遮住或底部裁切） */
  .sts-card { padding: 4px; border-radius: 9px; border-width: 2.2px; }
  .card-orb { width: 22px; height: 22px; font-size: 0.74rem; top: -6px; left: -6px; border-width: 1.8px; }
  .card-banner { font-size: 0.61rem; padding: 1.5px 2px 1.5px 11px; letter-spacing: -0.3px; }
  .card-art-frame { margin: 2px 0; }
  .card-type-pill { font-size: 0.51rem; padding: 1px 6px; bottom: -6px; }
  .card-body-box { padding: 8px 3px 3px; }
  .card-body-text { font-size: 0.55rem; line-height: 1.16; }
  .card-kw-line { margin-top: 2px; }

  /* 彈窗內卡牌（選牌獎勵／牌組檢視／百科） */
  .modal-bg { padding: 6px max(10px, var(--safe-r)) 6px max(10px, var(--safe-l)); }
  .modal-inner { max-height: calc(var(--app-h, 100dvh) - 12px); padding: 10px 14px; border-radius: 10px; }
  .modal-inner .card-pick-row { gap: 10px; margin: 8px 0; }
  .modal-inner .sts-card { width: 118px; height: 162px; padding: 5px; }
  .modal-inner .card-art-frame { height: 46px; }
  .modal-inner .card-banner { font-size: 0.65rem; padding: 2px 3px 2px 12px; }
  .modal-inner .card-body-text { font-size: 0.58rem; line-height: 1.2; }
  .shop-inspect-wallet { padding: 5px 12px; gap: 10px; font-size: 0.8rem; }
  .shop-inspect-wallet .siw-gold, .shop-inspect-wallet .siw-price { font-size: 0.88rem; }
  .shop-inspect-goods-card { padding: 10px 14px; gap: 12px; }
  .shop-inspect-ico { width: 52px; height: 52px; font-size: 2.1rem; }
  .shop-inspect-ico svg { width: 38px; height: 38px; }
  .shop-inspect-name { font-size: 0.98rem; }
  .shop-inspect-desc { font-size: 0.78rem; line-height: 1.38; }
  .upgrade-compare-stage { gap: 8px; padding: 4px 0 2px; }
  .upgrade-compare-cards { gap: 14px; }
  .upgrade-arrow { font-size: 1.5rem; }
  .upgrade-slot-label { font-size: 0.74rem; margin-bottom: 4px; }
  .upgrade-diff-badge { padding: 3px 10px; font-size: 0.78rem; }
  .modal-footer-bar { margin-top: 8px; padding-top: 8px; gap: 10px; }
  .upgrade-toggle-label { padding: 5px 11px; font-size: 0.78rem; gap: 7px; }
  .upgrade-toggle-label input { width: 15px; height: 15px; }
  .settings-box { max-height: calc(var(--app-h, 100dvh) - 16px); overflow-y: auto; padding: 12px 16px; gap: 8px; }
  .action-btn { padding: 7px 15px; font-size: 0.82rem; }

  /* 主頁橫屏左右分佈 */
  .home-title-box { top: 10%; left: auto; right: max(6%, var(--safe-r)); transform: none; text-align: right; }
  .home-logo { font-size: clamp(2rem, 6vw, 3rem); letter-spacing: 3px; }
  .home-subtitle { font-size: 0.92rem; letter-spacing: 4px; margin-top: 4px; }
  .home-menu { left: max(5%, var(--safe-l)); bottom: 8%; gap: 4px; min-width: 210px; }
  .home-menu-btn { --home-button-inset: 14px; padding-block: 6px; font-size: 0.98rem; letter-spacing: 1px; }

  /* 2. 戰鬥結束戰利品面板精簡適配（絕不頂到頂部資訊列、四項獎勵也能輕鬆一屏收齊） */
  .loot-backdrop {
    inset: 34px 0 0 0; padding: 4px 12px 8px; justify-content: center;
  }
  .loot-ribbon {
    min-width: 196px; padding: 4px 26px; margin-bottom: -10px;
    font-size: 0.98rem; letter-spacing: 2px; border-radius: 14px / 8px;
  }
  .loot-ribbon::before, .loot-ribbon::after { top: 6px; width: 28px; height: 22px; }
  .loot-ribbon::before { left: -20px; }
  .loot-ribbon::after  { right: -20px; }
  .loot-box {
    width: min(312px, 56vw); min-height: 0;
    max-height: calc(var(--app-h, 100dvh) - 80px); overflow-y: auto; touch-action: pan-y;
    padding: 16px 12px 10px; gap: 6px;
  }
  .loot-item-btn { padding: 6px 10px; gap: 8px; font-size: 0.8rem; border-radius: 6px; }
  .loot-item-ico { font-size: 1.12rem; width: 24px !important; height: 24px !important; display: inline-flex; align-items: center; justify-content: center; }
  .loot-item-ico svg { width: 22px; height: 22px; }
  .loot-item-desc { font-size: 0.66rem; line-height: 1.24; margin-top: 1px; }
  .loot-skip-arrow {
    right: max(14px, var(--safe-r)); bottom: calc(12px + var(--safe-b));
    padding: 8px 20px 8px 16px; font-size: 0.86rem; letter-spacing: 1.5px;
    border-width: 2px; border-radius: 24px 32px 32px 12px;
  }
  .loot-tip { display: none; }

  /* 3. 商店一頁式橫屏精簡列與離開鈕（地毯由 fitShopCarpet 等比縮放免捲動） */
  .shop-stage { inset: 34px 0 0 0; padding: 3px max(8px, var(--safe-r)) 4px max(8px, var(--safe-l)); }
  .shop-up-floating { right: max(8px, var(--safe-r)); bottom: calc(8px + var(--safe-b)); padding: 4px 10px !important; font-size: 0.74rem !important; gap: 5px; white-space: nowrap; }
  .shop-up-toggle input { width: 13px; height: 13px; }
  .shop-not-for-sale { display: none; }
  .shop-leave-ribbon {
    bottom: calc(8px + var(--safe-b)); padding: 6px 18px 6px 12px;
    font-size: 0.84rem; letter-spacing: 1.5px; border-width: 2px;
  }
  /* 商店地毯內卡牌不受手牌縮小覆蓋，維持桌面原比例再整面等比縮放 */
  .shop-carpet .shop-card-slot .sts-card,
  .shop-carpet .shop-sold-placeholder,
  .shop-carpet .shop-remove-placard {
    width: 138px; height: 194px;
  }
  .shop-carpet .shop-card-slot .sts-card {
    padding: 7px; border-radius: 12px; border-width: 3px;
  }
  .shop-carpet .shop-card-slot .card-orb {
    width: 32px; height: 32px; font-size: 1rem; top: -9px; left: -9px; border-width: 2.5px;
  }
  .shop-carpet .shop-card-slot .card-banner { font-size: 0.78rem; padding: 3px 4px 3px 17px; letter-spacing: 0; }
  .shop-carpet .shop-card-slot .card-art-frame { height: 66px; margin: 4px 0; }
  .shop-carpet .shop-card-slot .card-type-pill { font-size: 0.62rem; padding: 1px 8px; bottom: -8px; }
  .shop-carpet .shop-card-slot .card-body-box { padding: 10px 5px 4px; }
  .shop-carpet .shop-card-slot .card-body-text { font-size: 0.72rem; line-height: 1.32; }
  .shop-carpet .shop-card-slot .card-kw-line { margin-top: 3px; }

  /* 4. 事件／營火／結局房間橫屏雙欄完整顯示（不直排擠出畫面） */
  .room-center {
    inset: 34px 0 0 0; padding: 6px max(12px, var(--safe-r)) 6px max(12px, var(--safe-l));
    justify-content: center;
  }
  .sts-panel { padding: 14px 18px; border-radius: 10px; }
  .sts-panel h2 { font-size: 1.25rem; margin-bottom: 6px; }
  .event-book-panel {
    width: min(860px, 95vw); max-height: calc(var(--app-h, 100dvh) - 44px);
    padding: 10px 14px 11px; border-radius: 10px; overflow-y: auto; touch-action: pan-y;
  }
  .event-header-bar { padding-bottom: 5px; margin-bottom: 8px; }
  .event-header-bar h2 { font-size: 1.12rem; letter-spacing: 1px; }
  .event-body-grid {
    grid-template-columns: minmax(150px, 32%) 1fr; gap: 14px; align-items: center;
  }
  .ev-cg-frame {
    max-height: calc(var(--app-h, 100dvh) - 110px); width: auto; max-width: 100%;
    margin: 0 auto; border-width: 2px;
  }
  #ev-story { font-size: 0.78rem !important; line-height: 1.44 !important; margin: 0 0 8px !important; }
  #ev-opts { gap: 5px !important; }
  .sts-choice-bar { padding: 6px 10px; font-size: 0.76rem; line-height: 1.3; border-radius: 7px; }
  .ev-choice-preview-tag { font-size: 0.64rem; padding: 1px 5px; margin-left: 5px; }
  .ev-reward-cards { gap: 8px; margin: 6px 0 8px; padding: 6px 8px; }
}
@media (max-height: 360px) {
  .card-orb { width: 19px; height: 19px; font-size: 0.68rem; top: -5px; left: -5px; }
  .card-banner { font-size: 0.56rem; padding: 1px 2px 1px 10px; }
  .card-type-pill { font-size: 0.47rem; padding: 1px 5px; bottom: -5px; }
  .card-body-box { padding: 7px 2px 2px; }
  .card-body-text { font-size: 0.5rem; line-height: 1.12; }
  .loot-backdrop { inset: 30px 0 0 0; }
  .loot-ribbon { font-size: 0.86rem; padding: 3px 20px; }
  .loot-box { padding: 14px 10px 8px; gap: 4px; }
  .loot-item-btn { padding: 5px 8px; font-size: 0.74rem; }
  .loot-skip-arrow { padding: 6px 15px 6px 12px; font-size: 0.78rem; }
  .shop-stage { inset: 30px 0 0 0; }
  .room-center { inset: 30px 0 0 0; padding: 4px 10px; }
  .event-book-panel { padding: 7px 10px; max-height: calc(var(--app-h, 100dvh) - 36px); }
  .event-header-bar { padding-bottom: 3px; margin-bottom: 5px; }
  .event-header-bar h2 { font-size: 0.96rem; }
  .event-body-grid { grid-template-columns: minmax(118px, 28%) 1fr; gap: 10px; }
  #ev-story { font-size: 0.7rem !important; line-height: 1.34 !important; margin-bottom: 5px !important; }
  .sts-choice-bar { padding: 4px 8px; font-size: 0.7rem; }
}
/* 原生 Android APK 已常駐沈浸式全螢幕，隱藏所有網頁全螢幕切換按鈕與橫幅 */
html.is-native-apk #tb-fs-btn,
html.is-native-apk #btn-fs-float,
html.is-native-apk #btn-set-fs,
html.is-native-apk #fs-mobile-banner { display: none !important; }

html.android-low-power :is(#hero-sprite > svg, .enemy-unit > svg, .enemy-intent, .lee-combat-art, #neow-whale) {
  animation: none;
}
html.android-low-power :is(.map-node.reachable, #chest-stage-btn) {
  animation: none;
  will-change: auto;
}

#card-modal, #card-modal *, #compendium-modal, #compendium-modal *, #card-inspect, #card-inspect * { touch-action: pan-y pinch-zoom; }
.beta-asc-step { justify-content: center; }
#tb-asc-badge { cursor: pointer; }
.map-boss-icons { display:inline-flex; align-items:center; justify-content:center; }
.map-boss-icons svg { width:72px; height:72px; }
.double-boss-node .map-boss-icons svg { width:46px; height:46px; }
.home-splash { color:#fde047; font-weight:900; font-size:clamp(0.8rem, 2.2vw, 1.2rem); text-shadow:2px 2px #332309; transform:rotate(-7deg); margin-top:0.55rem; }
.home-splash.is-corrupted {
  font-family: Consolas, "Courier New", monospace;
  font-size: clamp(0.72rem, 1.85vw, 1.06rem);
  letter-spacing: 0.06em;
  color: #ff4d7d;
  text-shadow: 2px 0 0 rgba(0, 240, 255, 0.72), -2px 0 0 rgba(255, 42, 109, 0.78), 0 0 12px rgba(255, 42, 109, 0.55);
  transform: rotate(-4deg);
  white-space: nowrap;
  animation: homeSplashGlitch 2.8s steps(1) infinite;
}
@keyframes homeSplashGlitch {
  0%, 84%, 100% { transform: rotate(-4deg) translate(0, 0); opacity: 0.96; }
  86% { transform: rotate(-4deg) translate(-2px, 1px) skewX(-5deg); opacity: 0.82; }
  89% { transform: rotate(-4deg) translate(2px, -1px) skewX(4deg); opacity: 1; }
  92% { transform: rotate(-4deg) translate(-1px, 0); opacity: 0.9; }
}
.beta-info-dialog { width:min(560px, 92vw); max-height:85dvh; overflow:auto; touch-action:pan-y; padding:1rem 1.4rem; background:#201a1c; color:#ffedcf; border:1px solid #b08754; border-radius:14px; }
.beta-info-dialog::backdrop { background:#000a; }
.beta-info-dialog p, .beta-info-dialog li { margin:0.65em 0; line-height:1.5; }
.beta-info-dialog .beta-tutorial-controls { display:flex; flex-wrap:wrap; gap:0.6rem; margin:0.8rem 0; }

.wang-portrait { margin:auto; width:min(27vw, 250px); text-align:center; font-size:1.2rem; color:#fde9b7; }
.wang-portrait img { display:block; width:100%; margin-bottom:0.4em; }

#combat-pet { position:absolute; top:22%; left:78%; width:clamp(52px,7vw,106px); text-align:center; color:#e4d2ff; z-index:2; pointer-events:none; }
.combat-pet svg, .relic-enc-ico svg, .relic-icon > svg, .loot-item-ico svg { display:block; max-width:100%; height:auto; margin:auto; }
#btn-return-loot[hidden] { display:none; }
.run-history-row { background:#19171f; border:1px solid #5d4c3a; border-radius:8px; padding:7px 10px; margin:6px 0; }
.run-history-row summary { cursor:pointer; font-weight:700; color:#f0d6a3; }
.run-history-row ul { columns:2; padding-left:1.1em; margin:5px 0; }
.relic-poodle-icon { display:inline-block; width:1.35em; vertical-align:middle; }
.relic-poodle-icon svg { display:block; width:100%; height:auto; }
.combat-pet .intent-svg { display:inline-block; width:18px; vertical-align:middle; }
.pet-intent, .pet-health { font-size:clamp(.58rem,1.2vw,.88rem); font-weight:800; white-space:nowrap; }
.combat-pet.pet-defeated { opacity:.5; }
.stone-btn.stone-sealed { filter: saturate(.45); opacity: .72; cursor: not-allowed; }
.home-menu-btn:disabled { opacity: .65; cursor: not-allowed; }
.enemy-unit.lee-awakened > .lee-combat-art {
  filter: drop-shadow(0 0 10px #ff524db8);
}
.enemy-unit.lee-awakened > .lee-combat-art::before {
  content: ''; position: absolute; inset: -14%; border-radius: 50%; pointer-events: none; z-index: -1;
  background: radial-gradient(ellipse at 50% 54%, rgba(255, 82, 77, 0.42) 0%, rgba(167, 25, 99, 0.28) 46%, transparent 74%);
  will-change: transform, opacity;
  animation: leeAuraBreath 2.6s ease-in-out infinite;
}
html.android-low-power .enemy-unit.lee-awakened > .lee-combat-art::before {
  animation: none; opacity: 0.72;
}
@keyframes leeAuraBreath {
  0%, 100% { opacity: 0.62; transform: scale3d(0.95, 0.95, 1); }
  50%      { opacity: 1;    transform: scale3d(1.08, 1.08, 1); }
}

.lee-cinematic {
  position: fixed; inset: 0; overflow: hidden; z-index: 155; pointer-events: none;
  isolation: isolate;
}
.lee-transformation {
  background: radial-gradient(ellipse at 50% 52%, #552041 0%, #180c24 37%, #07040df5 73%);
  animation: leeCinemaEnvelope var(--lee-duration) linear both;
}
.lee-transform-stage {
  position: absolute; inset: 4vh 0 10vh;
  display: grid; place-items: center;
}
.lee-transform-stage img {
  grid-area: 1/1; max-width: 78vw; object-fit: contain; object-position: center bottom;
}
.lee-transform-old {
  height: min(61vh, 450px);
  filter: drop-shadow(0 0 18px #bd225b);
  will-change: transform, opacity;
  animation: leeOldForm var(--lee-duration) both;
}
.lee-transform-new {
  height: min(81vh, 710px);
  filter: drop-shadow(0 0 20px #ff667d);
  will-change: transform, opacity;
  animation: leeNewForm var(--lee-duration) both;
}
.lee-transform-sigil, .lee-transform-wave, .lee-transform-surge, .lee-transform-embers {
  position: absolute; top: 48%; left: 50%; translate: -50% -50%; aspect-ratio: 1;
  will-change: transform, opacity;
}
.lee-transform-sigil {
  width: min(62vw, 70vh); border: 1px solid #f273a5a8; border-radius: 50%;
  box-shadow: 0 0 36px #f8126277, inset 0 0 45px #f8167155;
  background: radial-gradient(circle, transparent 51%, #ffaf8933 52%, transparent 54%),
    repeating-conic-gradient(from 4deg, #f2bd9755 0deg 1deg, transparent 1deg 30deg);
  mask-image: radial-gradient(circle, transparent 33%, #000 53%, #000 70%, transparent 73%);
  animation: leeSigilRise var(--lee-duration) ease-in-out both;
}
.lee-transform-surge {
  width: min(90vw, 108vh); border-radius: 50%;
  background: conic-gradient(from 20deg, transparent, #6e286755, transparent, #ff7c6666, transparent, #ab2b6777, transparent);
  mask-image: radial-gradient(circle, transparent 14%, #000 42%, transparent 72%);
  animation: leePressure var(--lee-duration) ease-out both;
}
.lee-transform-embers {
  width: min(70vw, 86vh);
  background: radial-gradient(circle at 30% 20%, #f6be8d 0 2px, transparent 3px),
    radial-gradient(circle at 70% 36%, #f4aabb 0 1px, transparent 3px),
    radial-gradient(circle at 13% 69%, #e977a8 0 1px, transparent 3px),
    radial-gradient(circle at 85% 77%, #f6be8d 0 2px, transparent 3px),
    radial-gradient(circle at 57% 8%, #f6be8d 0 1px, transparent 3px),
    radial-gradient(circle at 45% 86%, #ff8a97 0 2px, transparent 3px);
  animation: leeEmbersLift var(--lee-duration) ease-out both;
}
.lee-transform-wave {
  width: min(75vw, 85vh); border: 2px solid #ffaab6;
  border-radius: 50%; box-shadow: 0 0 28px #ec587c, inset 0 0 25px #ff627573;
  animation: leeTransformWave var(--lee-duration) ease-out both;
}
.lee-transform-copy {
  position: absolute; inset: auto 4vw 7vh; text-align: center;
  color: #fff1dc; font-family: var(--sts-serif); text-shadow: 0 2px 5px #20091c, 0 0 18px #d72275;
  animation: leeCallout var(--lee-duration) both;
}
.lee-transform-copy span { display: block; font-size: clamp(.7rem, 2vmin, 1.05rem); letter-spacing: .19em; }
.lee-transform-copy strong { display: block; font-size: clamp(1.65rem, 6.7vmin, 4.6rem); }

@keyframes leeCinemaEnvelope { 0%, 100% { opacity: 0; } 8%, 91% { opacity: 1; } }
@keyframes leeOldForm {
  0% { opacity: 0; transform: scale3d(.9,.9,1); }
  14% { opacity: 1; transform: scale3d(1,1,1); }
  45% { opacity: 1; transform: scale3d(1.07,1.07,1); }
  52%, 100% { opacity: 0; transform: scale3d(1.11,1.11,1); }
}
@keyframes leeNewForm {
  0%, 43% { opacity: 0; transform: scale3d(.93,.93,1); }
  53% { opacity: 1; transform: scale3d(1.04,1.04,1); }
  100% { opacity: 1; transform: scale3d(1.09,1.09,1); }
}
@keyframes leeSigilRise {
  0% { opacity: 0; transform: scale(.65) rotate(-25deg); }
  43% { opacity: .95; transform: scale(1) rotate(25deg); }
  100% { opacity: .24; transform: scale(1.33) rotate(70deg); }
}
@keyframes leePressure {
  0%, 24% { opacity: 0; transform: scale(.65); }
  54% { opacity: .91; transform: scale(1.1); }
  100% { opacity: .45; transform: scale(1.5) rotate(55deg); }
}
@keyframes leeEmbersLift { from { opacity: .25; transform: translateY(12%) scale(.75); } to { opacity: .85; transform: translateY(-16%) scale(1.35); } }
@keyframes leeTransformWave {
  0%, 44% { opacity: 0; transform: scale(.3); }
  50% { opacity: .8; transform: scale(.46); }
  83%, 100% { opacity: 0; transform: scale(1.75); }
}
@keyframes leeCallout { 0%, 47% { opacity: 0; transform: translateY(10px); } 62%, 100% { opacity: 1; transform: none; } }

.lee-attack { animation: leeCinemaEnvelope var(--lee-duration) linear both; }
.lee-attack-veil { position: absolute; inset: 0; background: linear-gradient(115deg,#18092370,transparent 55%,#48102678); }
.lee-heavy .lee-attack-veil { background: radial-gradient(ellipse at var(--strike-x) var(--strike-y),#71134415,#15061be0); }
.lee-attack-name {
  position: absolute; inset: 12vh 0 auto; color: #ffe1cf; font: 900 clamp(1.1rem, 4.6vmin, 3rem) var(--sts-serif);
  text-align: center; text-shadow: 0 0 14px #d92762, 0 2px 5px #1c0416; letter-spacing: .2em;
}
.lee-impact { position: absolute; left: var(--strike-x); top: var(--strike-y); }
.lee-impact i { position: absolute; display: block; }
.lee-attack-slash {
  left: 0; top: 0; width: clamp(120px, 29vmin, 340px); height: clamp(12px, 3vmin, 28px);
  translate: -50% -50%; rotate: var(--angle); transform-origin: 85% 50%;
  clip-path: polygon(0 56%, 64% 7%, 100% 0, 76% 70%, 28% 100%);
  background: linear-gradient(90deg, #ac174e00, #e12680df 24%, #ffc1c6 64%, #fff4e0 94%);
  animation: leeSlashStroke .4s var(--delay) ease-out both;
}
@keyframes leeSlashStroke { 0% { opacity: 0; transform: translateX(28%) scaleX(.3); } 22% { opacity: 1; transform: none; } 100% { opacity: 0; transform: translateX(-21%) scaleX(1.18); } }
.lee-judgment-charge, .lee-judgment-wave {
  width: clamp(90px, 24vmin, 235px); aspect-ratio: 1; translate: -50% -50%;
  border: 2px solid #f596bf; border-radius: 50%; box-shadow: 0 0 28px #ed477cac;
}
.lee-judgment-charge { animation: leeJudgmentCharge var(--judgment-impact) ease-in both; background: radial-gradient(circle, #ff967142 14%, transparent 65%); }
.lee-judgment-wave { animation: leeJudgmentWave .67s var(--judgment-impact) ease-out both; }
.lee-judgment-beam {
  bottom: -12vh; width: clamp(38px, 14vmin, 160px); height: 85vh; translate: -50% 0;
  background: linear-gradient(90deg, #d4125e00, #eb3768 22%, #ffcaab 43%, #ffeedd 50%, #ff779c 70%, #d4125e00);
  clip-path: polygon(30% 0, 82% 0, 75% 69%, 100% 100%, 0 100%, 23% 68%);
  animation: leeJudgmentBeam .76s var(--judgment-impact) ease-out both;
}
@keyframes leeJudgmentCharge { from { opacity: 0; transform: scale(1.3); } to { opacity: .9; transform: scale(.45); } }
@keyframes leeJudgmentWave { 0% { opacity: .86; transform: scale(.46); } 100% { opacity: 0; transform: scale(1.95); } }
@keyframes leeJudgmentBeam { 0% { opacity: 0; transform: scaleX(.3); } 18% { opacity: .88; transform: scaleX(1); } 100% { opacity: 0; transform: scaleX(.15); } }
@media (prefers-reduced-motion: reduce) {
  .enemy-unit.lee-awakened > .lee-combat-art { animation: none; }
  .lee-transform-sigil, .lee-transform-surge, .lee-transform-embers, .lee-transform-wave { display: none; }
  .lee-transform-old { animation-name: leeOldDissolve; }
  .lee-transform-new { animation-name: leeNewDissolve; }
  .lee-transform-copy { animation-name: leeNewDissolve; }
  .lee-attack-slash, .lee-judgment-charge, .lee-judgment-wave, .lee-judgment-beam { animation-name: leeQuietImpact; }
}
@keyframes leeOldDissolve { 0%, 43% { opacity: 1; } 54%, 100% { opacity: 0; } }
@keyframes leeNewDissolve { 0%, 43% { opacity: 0; } 56%, 100% { opacity: 1; } }
@keyframes leeQuietImpact { 0%, 100% { opacity: 0; } 30% { opacity: .48; } }

.tb-potions.expanded-belt { display:grid; grid-template-columns:repeat(5, minmax(0, 1fr)); gap:2px; }
.expanded-belt .pot-slot { width:clamp(14px, 2.4vw, 24px); height:clamp(14px, 2.4vh, 24px); }

.combat-tutorial {
  position: fixed; top: max(54px, calc(var(--safe-t) + 40px)); left: 50%;
  transform: translateX(-50%); z-index: 80; width: min(490px, 88vw);
  padding: 9px 13px; color: #fff2d4; background: #171219f5;
  border: 1px solid #d8b566; border-radius: 9px;
  box-shadow: 0 6px 26px #0009; pointer-events: none;
}
.combat-tutorial.near-bottom { top: auto; bottom: max(14px, calc(var(--safe-b) + 10px)); }
#map-overlay.open + .combat-tutorial { visibility: hidden; }
.combat-tutorial h2 { margin: 0 0 4px; font-size: 1rem; color: #ffe2a0; }
.combat-tutorial p { margin: 0; font-size: .86rem; line-height: 1.42; }
.combat-tutorial-controls, .combat-tutorial-controls > div:not([hidden]) {
  display: flex; flex-wrap: wrap; gap: 6px;
}
.combat-tutorial-controls { padding-top: 6px; }
.combat-tutorial-controls button { padding: 3px 9px; font-size: .82rem; pointer-events: auto; }
.tutorial-highlight { outline: 2px solid #fde68a; outline-offset: 3px; }
@media (max-height: 480px) {
  .combat-tutorial { top: max(41px, calc(var(--safe-t) + 32px)); padding: 6px 10px; }
  .combat-tutorial p { font-size: .78rem; }
  .combat-tutorial-controls button { font-size: .75rem; }
}

/* ==================== 結局模式、終幕與原初之王特效 ==================== */
.sel-asc-row.ending-active {
  border-color: rgba(255, 42, 109, 0.85) !important;
  background: linear-gradient(135deg, rgba(46, 8, 28, 0.92), rgba(14, 16, 40, 0.94)) !important;
  box-shadow: 0 0 18px rgba(255, 42, 109, 0.35), inset 0 0 14px rgba(0, 240, 255, 0.16);
}
.sel-asc-row.ending-active .sel-asc-lvl {
  color: #ffe4ec !important;
  text-shadow: 0 0 10px #ff2a6d, 1px 0 0 #00f0ff;
}
.tb-ending-badge {
  background: linear-gradient(135deg, #4c0519, #1e1b4b) !important;
  border-color: #ff2a6d !important;
  color: #ffe4ec !important;
  box-shadow: 0 0 12px rgba(255, 42, 109, 0.55);
}
.relic-lee-icon {
  display: inline-flex; width: 1.4em; height: 1.4em; border-radius: 50%; overflow: hidden;
  border: 1.5px solid #f472b6; vertical-align: middle; background: #160a1e;
  box-shadow: 0 0 6px rgba(244, 114, 182, 0.55);
}
.relic-lee-icon img { width: 100%; height: 100%; object-fit: cover; object-position: top center; display: block; }

#act-intro.final-ending-act {
  background: radial-gradient(ellipse at 50% 50%, rgba(74, 8, 34, 0.92), rgba(7, 3, 14, 0.98) 72%);
}
#act-intro.final-ending-act .act-intro-frame {
  border-color: rgba(255, 42, 109, 0.85);
  box-shadow: 0 0 42px rgba(255, 42, 109, 0.45), inset 0 0 28px rgba(0, 240, 255, 0.22);
}
#act-intro.final-ending-act h2 {
  color: #fff1f5;
  text-shadow: 0 0 18px #ff2a6d, 3px 0 0 rgba(0, 240, 255, 0.7), -3px 0 0 rgba(255, 42, 109, 0.7);
  animation: wangTextJitter 1.4s steps(1) infinite;
}

/* 終幕地圖 ??? 雜訊王條悟圖示（刻意模糊與雜訊覆蓋，不洩漏真面目） */
.map-wang-glitched {
  position: relative; width: 64px; height: 64px; border-radius: 50%; overflow: hidden;
  display: inline-grid; place-items: center; background: #090511;
  border: 2px solid #ff2a6d; box-shadow: 0 0 16px rgba(255, 42, 109, 0.65), 0 0 24px rgba(0, 240, 255, 0.3);
}
.map-wang-glitched img {
  width: 100%; height: 100%; object-fit: cover;
  filter: contrast(2.8) brightness(0.45) grayscale(0.85) blur(3.5px);
  transform: scale(1.12);
}
.map-wang-glitched::before {
  content: ''; position: absolute; inset: 0;
  background:
    repeating-linear-gradient(0deg, rgba(0,0,0,0.62) 0 2px, rgba(255,255,255,0.22) 2px 3px, rgba(255,30,86,0.24) 3px 5px),
    repeating-linear-gradient(90deg, rgba(0,240,255,0.18) 0 4px, transparent 4px 9px);
  mix-blend-mode: hard-light;
  animation: mapNoiseFlicker 0.22s steps(2) infinite;
}
.map-wang-glitched::after {
  content: '???'; position: absolute; inset: 0; display: grid; place-items: center;
  font-family: var(--sts-serif); font-weight: 900; font-size: 1.15rem; letter-spacing: 0.08em;
  color: #fff1f5; text-shadow: 0 0 10px #ff2a6d, 2px 0 0 #00f0ff, -2px 0 0 #ff2a6d;
}
@keyframes mapNoiseFlicker {
  0% { transform: translate(0, 0); opacity: 0.92; }
  50% { transform: translate(-2px, 1px); opacity: 0.74; }
  100% { transform: translate(2px, -1px); opacity: 0.96; }
}

/* 終幕開場：終焉 CodeName:Lee 覺醒姿態告別＋光幕粒子消逝（全解析度自適應對稱舞台） */
.tower-scene.lee-farewell-mode h2 {
  top: max(12px, calc(var(--safe-t) + 10px));
  font-size: clamp(1rem, 4.2vmin, 2rem);
}
.tower-scene.lee-farewell-mode #tower-hero {
  position: absolute;
  left: 24%;
  right: auto;
  bottom: clamp(86px, 24dvh, 26%);
  width: clamp(64px, min(20vw, 24dvh), 166px);
  transform: translateX(-50%);
  transform-origin: 50% 85%;
}
.tower-scene.lee-farewell-mode #tower-lee {
  position: absolute;
  left: 74%;
  right: auto;
  bottom: clamp(82px, 22dvh, 25%);
  width: auto;
  max-width: 44vw;
  display: grid;
  place-items: center;
  transform: translateX(-50%);
  transform-origin: 50% 60%;
}
.lee-farewell-wrap {
  position: relative;
  height: clamp(132px, min(46dvh, 42vw), 330px);
  width: clamp(100px, min(35dvh, 36vw), 255px);
  display: grid;
  place-items: center;
}
.lee-farewell-halo {
  position: absolute;
  width: min(92%, 100%);
  max-height: 92%;
  aspect-ratio: 1;
  border-radius: 50%;
  border: 1.5px solid rgba(246, 190, 141, 0.42);
  box-shadow: 0 0 38px rgba(236, 72, 153, 0.42), inset 0 0 34px rgba(251, 191, 36, 0.22);
  transition: transform 2.8s ease, opacity 2.8s ease;
}
.lee-farewell-img {
  position: relative; z-index: 2;
  height: 100%; width: auto; max-width: 100%; max-height: 100%;
  object-fit: contain; display: block;
  filter: drop-shadow(0 0 14px rgba(244, 114, 182, 0.65));
  -webkit-mask-image: linear-gradient(to top, transparent var(--lee-dissolve, -20%), #000 calc(var(--lee-dissolve, -20%) + 18%));
  mask-image: linear-gradient(to top, transparent var(--lee-dissolve, -20%), #000 calc(var(--lee-dissolve, -20%) + 18%));
}
.lee-farewell-scan {
  position: absolute; left: 4%; right: 4%; height: 3px; bottom: var(--lee-scan-y, -10%); z-index: 4;
  background: linear-gradient(90deg, transparent, #fde047, #fff7ed, #f472b6, transparent);
  box-shadow: 0 0 16px #fde047, 0 0 30px #ec4899; opacity: 0; pointer-events: none;
}
.lee-farewell-canvas {
  position: absolute; inset: 0; width: 100%; height: 100%; z-index: 12; pointer-events: none;
}
.lee-farewell-relic-pop {
  position: absolute; top: clamp(54px, 9.5dvh, 76px); left: 50%; transform: translateX(-50%);
  z-index: 16; padding: clamp(5px, 1.2vmin, 8px) clamp(12px, 2.6vw, 18px); border-radius: 999px;
  max-width: min(92vw, 520px);
  background: linear-gradient(90deg, rgba(44, 16, 44, 0.94), rgba(88, 22, 68, 0.94));
  border: 1.5px solid rgba(251, 191, 36, 0.8); color: #fef3c7;
  font-weight: 800; font-size: clamp(0.76rem, 2.2vmin, 0.98rem);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.7), 0 0 18px rgba(244, 114, 182, 0.45);
  display: inline-flex; align-items: center; gap: 8px; opacity: 0; transition: opacity 0.45s ease;
  white-space: nowrap;
}
.lee-farewell-relic-pop.show { opacity: 1; }
@media (max-height: 540px) {
  .tower-scene.lee-farewell-mode h2 {
    top: max(6px, var(--safe-t));
    font-size: clamp(0.88rem, 3.6vmin, 1.32rem);
  }
  .tower-scene.lee-farewell-mode .lee-farewell-relic-pop {
    top: max(30px, calc(var(--safe-t) + 28px));
    padding: 3px 11px;
    font-size: clamp(0.68rem, 2.4vmin, 0.84rem);
  }
  .tower-scene.lee-farewell-mode .tower-dialog {
    padding: 6px 12px;
    bottom: max(6px, calc(2dvh + var(--safe-b)));
  }
  .tower-scene.lee-farewell-mode .tower-dialog .td-speaker { font-size: 0.7rem; margin-bottom: 2px; }
  .tower-scene.lee-farewell-mode .tower-dialog .td-text { font-size: clamp(0.82rem, 3.2vmin, 1.02rem); line-height: 1.35; }
  .tower-scene.lee-farewell-mode #tower-hero {
    bottom: max(66px, calc(23dvh + var(--safe-b)));
    width: clamp(44px, min(16vw, 24dvh, calc((100dvh - 122px) * 0.72)), 104px);
  }
  .tower-scene.lee-farewell-mode #tower-lee {
    bottom: max(64px, calc(22dvh + var(--safe-b)));
  }
  .tower-scene.lee-farewell-mode .lee-farewell-wrap {
    height: clamp(56px, min(44dvh, calc(100dvh - 122px), 42vw), 196px);
    width: clamp(44px, min(34dvh, calc((100dvh - 122px) * 0.78), 34vw), 152px);
  }
}

/* 原初之王:王條悟 戰鬥場內型態 2 氣場與周圍動態雜訊 */
.enemy-unit.is-primordial-wang .wang-primordial-art {
  position: relative; width: 196px; height: 224px; display: grid; place-items: center;
  margin: 0 auto 2px; overflow: visible;
}
.enemy-unit.is-primordial-wang.wang-intro-hidden { opacity: 0; pointer-events: none; }
.wang-primordial-ring-outer, .wang-primordial-ring-inner {
  position: absolute; top: 50%; left: 50%; border-radius: 50%; pointer-events: none;
}
.wang-primordial-ring-outer {
  width: 218px; height: 218px; transform: translate3d(-50%, -50%, 0);
  border: 1.5px solid rgba(255, 62, 118, 0.62);
  box-shadow: 0 0 28px rgba(255, 34, 98, 0.48), inset 0 0 28px rgba(0, 240, 255, 0.24);
  background: repeating-conic-gradient(from 0deg, rgba(255, 86, 130, 0.25) 0deg 2deg, transparent 2deg 18deg);
  mask-image: radial-gradient(circle, transparent 58%, #000 66%, #000 78%, transparent 82%);
  will-change: transform;
  animation: wangRingSpin 16s linear infinite;
}
.wang-primordial-ring-inner {
  width: 174px; height: 174px; transform: translate3d(-50%, -50%, 0);
  border: 1px dashed rgba(56, 232, 255, 0.58);
  box-shadow: 0 0 20px rgba(56, 232, 255, 0.34);
  will-change: transform;
  animation: wangRingSpinRev 11s linear infinite;
}
.wang-primordial-glow {
  position: absolute; inset: -16px; border-radius: 50%; pointer-events: none;
  background: radial-gradient(ellipse at 50% 48%, rgba(255, 45, 98, 0.44) 0%, rgba(128, 22, 178, 0.26) 44%, transparent 74%);
  will-change: transform, opacity;
  animation: wangGlowPulse 2.4s ease-in-out infinite;
}
.wang-primordial-portrait {
  position: relative; width: 158px; height: 214px; z-index: 3;
  will-change: transform;
  animation: wangFloat 3.4s ease-in-out infinite;
}
.wang-primordial-portrait img {
  position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; pointer-events: none; user-select: none;
}
.wang-primordial-main {
  z-index: 3;
  filter: drop-shadow(0 0 10px rgba(255, 48, 104, 0.85)) drop-shadow(0 0 20px rgba(145, 32, 220, 0.65));
}
.wang-primordial-glitch-r {
  z-index: 2; opacity: 0;
  filter: saturate(2.1) hue-rotate(-14deg);
  will-change: transform, opacity;
  animation: wangGlitchSliceR 2.6s steps(1) infinite;
}
.wang-primordial-glitch-c {
  z-index: 2; opacity: 0;
  filter: saturate(2.0) hue-rotate(155deg);
  will-change: transform, opacity;
  animation: wangGlitchSliceC 3.1s steps(1) infinite;
}
.wang-primordial-canvas {
  position: absolute; inset: -24px -38px; width: calc(100% + 76px); height: calc(100% + 48px);
  z-index: 4; pointer-events: none; transform: translateZ(0);
}
@keyframes wangRingSpin { to { transform: translate3d(-50%, -50%, 0) rotate(360deg); } }
@keyframes wangRingSpinRev { to { transform: translate3d(-50%, -50%, 0) rotate(-360deg); } }
@keyframes wangGlowPulse { 0%, 100% { transform: scale3d(0.96, 0.96, 1); opacity: 0.72; } 50% { transform: scale3d(1.08, 1.08, 1); opacity: 1; } }
@keyframes wangFloat { 0%, 100% { transform: translate3d(0, 0, 0); } 50% { transform: translate3d(0, -6px, 0); } }
@keyframes wangGlitchSliceR {
  0%, 72%, 100% { opacity: 0; transform: translate3d(0, 0, 0); }
  74% { opacity: 0.56; clip-path: inset(12% 0 62% 0); transform: translate3d(-7px, -1px, 0); }
  77% { opacity: 0.56; clip-path: inset(56% 0 18% 0); transform: translate3d(6px, 1px, 0); }
  80% { opacity: 0.52; clip-path: inset(28% 0 46% 0); transform: translate3d(-5px, 0, 0); }
  83% { opacity: 0; transform: translate3d(0, 0, 0); }
  91% { opacity: 0.56; clip-path: inset(8% 0 74% 0); transform: translate3d(-8px, 0, 0); }
  94% { opacity: 0.52; clip-path: inset(68% 0 10% 0); transform: translate3d(7px, -1px, 0); }
}
@keyframes wangGlitchSliceC {
  0%, 66%, 100% { opacity: 0; transform: translate3d(0, 0, 0); }
  68% { opacity: 0.54; clip-path: inset(38% 0 36% 0); transform: translate3d(7px, 1px, 0); }
  71% { opacity: 0.54; clip-path: inset(16% 0 66% 0); transform: translate3d(-6px, -1px, 0); }
  74% { opacity: 0; transform: translate3d(0, 0, 0); }
  86% { opacity: 0.54; clip-path: inset(48% 0 24% 0); transform: translate3d(8px, 0, 0); }
  89% { opacity: 0.50; clip-path: inset(22% 0 58% 0); transform: translate3d(-5px, 1px, 0); }
}
@keyframes wangTextJitter {
  0%, 88%, 100% { transform: translate(0, 0); }
  90% { transform: translate(-2px, 1px); }
  93% { transform: translate(2px, -1px); }
  96% { transform: translate(-1px, 0); }
}
@media (max-width: 960px) {
  .enemy-unit.is-primordial-wang .wang-primordial-art { width: 158px; height: 180px; }
  .wang-primordial-ring-outer { width: 174px; height: 174px; }
  .wang-primordial-ring-inner { width: 140px; height: 140px; }
  .wang-primordial-portrait { width: 128px; height: 172px; }
}
@media (max-height: 540px) {
  .enemy-unit.is-primordial-wang .wang-primordial-art { width: 122px; height: 132px; }
  .wang-primordial-ring-outer { width: 132px; height: 132px; }
  .wang-primordial-ring-inner { width: 106px; height: 106px; }
  .wang-primordial-portrait { width: 96px; height: 128px; }
}
@media (max-height: 410px) {
  .enemy-unit.is-primordial-wang .wang-primordial-art { width: 96px; height: 102px; }
  .wang-primordial-ring-outer { width: 104px; height: 104px; }
  .wang-primordial-ring-inner { width: 84px; height: 84px; }
  .wang-primordial-portrait { width: 76px; height: 98px; }
}

/* 原初之王進場次元撕裂＋雜訊包圍與消散演出層（鎖定全畫面輸入） */
.wang-intro-overlay {
  position: fixed; inset: 0; z-index: 175; pointer-events: all;
  display: flex; align-items: center; justify-content: center; overflow: hidden;
  background: radial-gradient(ellipse at 50% 50%, #160722 0%, #05020a 72%);
  isolation: isolate;
}
.wang-intro-overlay.phase-reveal { background: transparent; }
.wang-rift-crack {
  position: absolute; top: -4%; bottom: -4%; left: 50%; width: min(56vw, 440px);
  transform: translate3d(-50%, 0, 0) scaleX(0.012);
  transform-origin: center center;
  background: linear-gradient(180deg, transparent, #67e8f9 14%, #ffffff 50%, #ff2a6d 86%, transparent);
  box-shadow: 0 0 26px #fff, 0 0 60px #ff2a6d, 0 0 96px #00f0ff;
  clip-path: polygon(45% 0%, 62% 10%, 32% 22%, 70% 35%, 24% 49%, 76% 64%, 34% 79%, 58% 92%, 44% 100%, 38% 92%, 22% 79%, 62% 64%, 14% 49%, 58% 35%, 20% 22%, 48% 10%, 38% 0%);
  will-change: transform, opacity;
  transition: transform 2.6s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.6s ease;
}
.wang-intro-overlay.rift-open .wang-rift-crack { transform: translate3d(-50%, 0, 0) scaleX(1); }
.wang-rift-void {
  position: absolute; inset: 0; pointer-events: none; opacity: 0;
  background: radial-gradient(circle at 50% 50%, rgba(255, 42, 109, 0.25), rgba(0, 240, 255, 0.12) 38%, transparent 70%);
  transition: opacity 1.8s ease;
}
.wang-intro-overlay.rift-open .wang-rift-void { opacity: 1; }
.wang-intro-form1 {
  position: relative; z-index: 4; width: min(44vmin, 250px); height: min(44vmin, 250px);
  border-radius: 50%; object-fit: cover; opacity: 0; transform: scale(0.35);
  filter: contrast(2.8) grayscale(0.85) blur(6px);
  transition: opacity 0.9s ease, transform 1.1s cubic-bezier(0.16, 1, 0.3, 1), filter 1.2s ease;
}
.wang-intro-form1.emerged { opacity: 1; transform: scale(1); }
.wang-intro-form1.revealed { filter: drop-shadow(0 0 26px #ff2a6d) drop-shadow(0 0 46px rgba(0, 240, 255, 0.6)); }
.wang-intro-dlg {
  position: absolute; bottom: max(26px, 8vh); left: 50%; transform: translateX(-50%);
  width: min(580px, 90vw); padding: 14px 22px; border-radius: 10px; z-index: 8;
  background: rgba(11, 6, 20, 0.94); border: 1.8px solid rgba(255, 42, 109, 0.8);
  box-shadow: 0 10px 34px rgba(0, 0, 0, 0.85), 0 0 22px rgba(255, 42, 109, 0.35);
  text-align: center; font-family: var(--sts-serif); opacity: 0; transition: opacity 0.45s ease;
}
.wang-intro-dlg.show { opacity: 1; }
.wang-intro-dlg .sp { color: #ff85a2; font-size: 0.86rem; font-weight: 800; letter-spacing: 0.14em; margin-bottom: 5px; }
.wang-intro-dlg .tx { color: #fff4f7; font-size: clamp(1rem, 3.2vmin, 1.32rem); font-weight: 800; line-height: 1.5; }
.wang-intro-callout {
  position: absolute; inset: auto 4vw 10vh; text-align: center; z-index: 12;
  font-family: var(--sts-serif); pointer-events: none; opacity: 0; transition: opacity 0.7s ease;
}
.wang-intro-callout.show { opacity: 1; }
.wang-intro-callout span { display: block; font-size: clamp(0.75rem, 2.2vmin, 1.05rem); letter-spacing: 0.28em; color: #67e8f9; text-shadow: 0 0 12px #00f0ff; }
.wang-intro-callout strong { display: block; font-size: clamp(1.8rem, 6.8vmin, 4.2rem); color: #fff1f5; text-shadow: 0 0 24px #ff2a6d, 3px 0 0 #00f0ff, -3px 0 0 #ff2a6d; }
.wang-noise-canvas {
  position: fixed; inset: 0; width: 100%; height: 100%; z-index: 190; pointer-events: none;
}

/* 故意崩潰結局畫面 */
.wang-crash-screen {
  position: fixed; inset: 0; z-index: 99999; background: #030205; color: #e2e8f0;
  font-family: Consolas, "Courier New", monospace; padding: max(22px, 5vh) max(18px, 5vw);
  display: flex; flex-direction: column; justify-content: center; gap: 10px;
  overflow: hidden; user-select: none; cursor: none;
}
.wang-crash-screen::before {
  content: ''; position: absolute; inset: 0; pointer-events: none;
  background: repeating-linear-gradient(0deg, rgba(255,255,255,0.03) 0 1px, transparent 1px 3px);
}
.wang-crash-code { color: #ff2a6d; font-size: clamp(1.1rem, 3.8vmin, 1.85rem); font-weight: 900; letter-spacing: 0.06em; text-shadow: 2px 0 0 #00f0ff; }
.wang-crash-dump { color: #94a3b8; font-size: clamp(0.74rem, 2vmin, 0.92rem); line-height: 1.6; white-space: pre-wrap; max-width: 760px; }
.wang-crash-whisper { margin-top: 14px; color: #ffe4ec; font-family: var(--sts-serif); font-size: clamp(0.95rem, 2.8vmin, 1.2rem); opacity: 0.9; }
.wang-crash-screen.exiting {
  animation: wangCrashBlackout 0.24s steps(2) forwards;
}
@keyframes wangCrashBlackout {
  0% { filter: contrast(2.4) brightness(1.4); transform: translateX(-6px); }
  50% { filter: invert(1) contrast(3); transform: translateX(8px); }
  100% { opacity: 0; background: #000; transform: none; }
}

/* ==================== v1.4.0 第一幕「人類之都」＆終焉「CodeName:Lee」＆終幕異次元向量背景 ==================== */
.dungeon-bg-img {
  position: absolute; inset: 0; width: 100%; height: 100%;
  object-fit: cover; object-position: center 46%;
  pointer-events: none; z-index: 0; display: none;
}
.dungeon-bg-svg-hc,
.dungeon-bg-svg-void,
.dungeon-bg-svg-lee {
  position: absolute; inset: 0; width: 100%; height: 100%;
  pointer-events: none; z-index: 0; display: none;
  contain: strict; transform: translateZ(0);
}
.dungeon-scene.theme-human-city > .dungeon-bg-svg,
.dungeon-scene.theme-void > .dungeon-bg-svg,
.dungeon-scene.theme-final-lee > .dungeon-bg-svg { display: none; }
.dungeon-scene.theme-human-city > .dungeon-bg-svg-hc { display: block; }
.dungeon-scene.theme-final-lee > .dungeon-bg-svg-lee { display: block; }
.dungeon-scene.theme-void > .dungeon-bg-svg-void {
  display: block;
  animation: voidBgDrift 9s ease-in-out infinite;
}
@keyframes voidBgDrift {
  0%, 100% { transform: scale(1.015) translate3d(0, 0, 0); }
  50%      { transform: scale(1.038) translate3d(0, -3px, 0); }
}
.dungeon-scene.theme-human-city .dungeon-pillars {
  background: radial-gradient(ellipse at 50% 44%, transparent 46%, rgba(8, 7, 13, 0.72) 100%);
}
.dungeon-scene.theme-final-lee .dungeon-pillars {
  background: radial-gradient(ellipse at 50% 44%, rgba(225, 29, 72, 0.05) 0%, rgba(12, 5, 10, 0.36) 58%, rgba(6, 2, 5, 0.82) 100%);
}
.dungeon-scene.theme-final-lee.lee-phase2 .dungeon-pillars {
  background: radial-gradient(ellipse at 50% 44%, rgba(244, 63, 94, 0.14) 0%, rgba(22, 4, 12, 0.44) 56%, rgba(6, 2, 5, 0.88) 100%);
}
.dungeon-scene.theme-void .dungeon-pillars {
  background: radial-gradient(ellipse at 50% 42%, rgba(255, 42, 109, 0.06) 0%, rgba(10, 4, 22, 0.32) 58%, rgba(4, 2, 10, 0.84) 100%);
}
.dungeon-scene.theme-human-city .dungeon-floor,
.dungeon-scene.theme-final-lee .dungeon-floor,
.dungeon-scene.theme-void .dungeon-floor {
  background: linear-gradient(180deg, transparent 0%, rgba(5, 4, 10, 0.78) 100%);
  border-top: none;
}

/* 終焉「CodeName:Lee」王座殿專屬動態特效（預烘烤離屏貼圖＋零配置 GPU Canvas，穩定 60–120+ FPS） */
#lee-fx-layer {
  position: absolute; inset: 0; pointer-events: none; z-index: 1;
  display: none; overflow: hidden; contain: strict; transform: translateZ(0);
}
.dungeon-scene.theme-final-lee #lee-fx-layer { display: block; }
#lee-fx-canvas {
  position: absolute; inset: 0; width: 100%; height: 100%;
  transform: translateZ(0);
}

/* 第一章變體「人類之都」進場章節橫幅色調 */
#act-intro.human-city-act {
  color: #fde68a;
  background: radial-gradient(ellipse at 50% 62%, #4a2e45 0%, #1d1527 42%, #09070f 78%);
}
#act-intro.human-city-act .act-intro-frame {
  border-color: rgba(251, 191, 36, 0.82);
  box-shadow: 0 0 36px rgba(217, 119, 6, 0.32), inset 0 0 24px rgba(168, 85, 247, 0.16);
}

/* 終幕／原初之王 異次元動態雜訊與錯誤視窗層（位於背景與戰鬥角色之間，不遮擋互動） */
#void-fx-layer {
  position: absolute; inset: 0; pointer-events: none; z-index: 3;
  overflow: hidden; display: none; contain: strict; transform: translateZ(0);
}
.dungeon-scene.theme-void #void-fx-layer { display: block; }
#void-noise-canvas {
  position: absolute; inset: 0; width: 100%; height: 100%;
  opacity: 0.78; pointer-events: none; transform: translateZ(0);
}
.void-scanline-layer {
  position: absolute; inset: -36px 0 0 0; pointer-events: none;
  background:
    repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.16) 0 1px, transparent 1px 3px),
    linear-gradient(90deg, rgba(255, 42, 109, 0.06), transparent 18%, transparent 82%, rgba(0, 240, 255, 0.06));
  will-change: transform;
  animation: voidScanShift 6s linear infinite;
}
@keyframes voidScanShift {
  0%   { transform: translate3d(0, 0, 0); }
  100% { transform: translate3d(0, 36px, 0); }
}
#void-glitch-windows {
  position: absolute; inset: 46px 12px 175px 12px; pointer-events: none; overflow: hidden; contain: layout style;
}
.void-glitch-win {
  position: absolute;
  width: clamp(168px, 23vw, 272px);
  background: rgba(11, 6, 22, 0.88);
  border: 1.5px solid rgba(255, 42, 109, 0.78);
  box-shadow: 0 0 18px rgba(255, 42, 109, 0.34), -3px 0 0 rgba(0, 240, 255, 0.45), 3px 0 0 rgba(255, 42, 109, 0.45);
  border-radius: 4px;
  font-family: Consolas, "Courier New", monospace;
  color: #f8fafc;
  opacity: 0;
  will-change: transform, opacity;
  animation: voidErrPopup 3.2s cubic-bezier(0.2, 0.9, 0.3, 1) forwards;
}
.void-glitch-win.tone-cyan {
  border-color: rgba(0, 240, 255, 0.76);
  box-shadow: 0 0 18px rgba(0, 240, 255, 0.32), 2px 0 0 rgba(255, 42, 109, 0.48);
}
.void-gw-bar {
  display: flex; align-items: center; justify-content: space-between;
  padding: 3px 7px; font-size: clamp(0.6rem, 1.1vw, 0.72rem); font-weight: 900;
  background: linear-gradient(90deg, rgba(255, 42, 109, 0.78), rgba(76, 12, 54, 0.85));
  color: #fff1f5; letter-spacing: 0.04em;
}
.void-glitch-win.tone-cyan .void-gw-bar {
  background: linear-gradient(90deg, rgba(14, 116, 144, 0.84), rgba(30, 27, 75, 0.88));
  color: #ecfeff;
}
.void-gw-body {
  padding: 6px 8px; font-size: clamp(0.58rem, 1.05vw, 0.7rem); line-height: 1.42;
  color: #cbd5e1; white-space: pre-line; word-break: break-all;
}
.void-gw-body b { color: #ff85a2; }
.void-glitch-win.tone-cyan .void-gw-body b { color: #67e8f9; }
@keyframes voidErrPopup {
  0%   { opacity: 0; transform: scale(0.86) skewX(-8deg) translateY(8px); }
  9%   { opacity: 0.88; transform: scale(1.02) skewX(3deg) translateY(0); }
  14%  { opacity: 0.78; transform: scale(1) skewX(0deg); }
  48%  { opacity: 0.76; transform: translate(0, 0); }
  51%  { opacity: 0.42; transform: translate(-4px, 1px) skewX(-6deg); }
  55%  { opacity: 0.82; transform: translate(3px, -1px) skewX(2deg); }
  84%  { opacity: 0.72; transform: translate(0, 0); }
  92%  { opacity: 0.35; transform: translate(5px, -2px) skewX(10deg); }
  100% { opacity: 0; transform: scaleY(0.15) translateX(-14px); }
}
@media (max-height: 540px) {
  #void-glitch-windows { inset: 34px 8px 128px 8px; }
  .void-glitch-win { width: clamp(138px, 24vw, 200px); }
  .void-gw-bar { padding: 2px 5px; font-size: 0.56rem; }
  .void-gw-body { padding: 4px 6px; font-size: 0.54rem; line-height: 1.3; }
}
html.android-low-power .dungeon-scene.theme-void > .dungeon-bg-svg-void,
html.android-low-power .void-scanline-layer { animation: none; }
html.android-low-power #void-noise-canvas { mix-blend-mode: normal; opacity: 0.56; }
html.android-low-power .void-glitch-win { backdrop-filter: none; background: rgba(11, 6, 22, 0.88); }

/* 3 敵人編隊全解析度防重疊排版（適用人類之都強怪與群怪菁英） */
#battle-stage.has-multi-3 {
  padding-left: clamp(54px, 7vw, 118px);
  padding-right: clamp(72px, 7.5vw, 134px);
}
.enemies-wrap.multi-3 {
  gap: clamp(4px, 1.6vw, 24px);
  max-width: 72%;
  justify-content: flex-end;
}
.enemies-wrap.multi-3 .enemy-unit {
  padding: 6px 6px; min-width: 0; flex: 0 1 auto;
}
.enemies-wrap.multi-3 .enemy-unit > svg {
  max-height: clamp(64px, 18vh, 114px);
  max-width: clamp(58px, 14vw, 108px);
  width: auto;
}
.enemies-wrap.multi-3 .unit-hp-wrap {
  width: clamp(72px, 14vw, 116px);
}
.enemies-wrap.multi-3 .unit-name {
  font-size: clamp(0.64rem, 1.3vw, 0.84rem);
  max-width: clamp(78px, 15vw, 128px);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.enemies-wrap.multi-3 .enemy-intent {
  font-size: clamp(0.68rem, 1.35vw, 0.88rem);
}
@media (max-height: 540px) {
  #battle-stage.has-multi-3 {
    padding-left: max(58px, var(--safe-l));
    padding-right: max(92px, var(--safe-r));
  }
  .enemies-wrap.multi-3 { gap: clamp(2px, 1vw, 10px); max-width: 74%; }
  .enemies-wrap.multi-3 .enemy-unit { padding: 2px 3px; }
  .enemies-wrap.multi-3 .enemy-unit > svg { max-height: clamp(52px, 18vh, 78px); max-width: clamp(48px, 12vw, 76px); }
  .enemies-wrap.multi-3 .unit-hp-wrap { width: clamp(62px, 12vw, 88px); }
}
@media (max-width: 640px) {
  #battle-stage.has-multi-3 {
    padding-left: max(6px, var(--safe-l));
    padding-right: max(6px, var(--safe-r));
    gap: 4px;
  }
  #battle-stage.has-multi-3 .hero-side { flex: 0 0 auto; max-width: 96px; gap: 2px; }
  #battle-stage.has-multi-3 .hero-unit { max-width: 96px; }
  #battle-stage.has-multi-3 .hero-mech-bar { gap: 3px; transform: scale(0.76); transform-origin: bottom center; margin-bottom: 2px; }
  #battle-stage.has-multi-3 .mech-pip { padding: 1px 5px; font-size: 0.66rem; }
  #battle-stage.has-multi-3 #hero-sprite svg { max-height: 62px; max-width: 64px; }
  #battle-stage.has-multi-3 .hero-unit .unit-hp-wrap { width: 76px; }
  .enemies-wrap.multi-3 {
    flex: 1 1 0; min-width: 0; max-width: none;
    gap: 3px; justify-content: space-evenly;
  }
  .enemies-wrap.multi-3 .enemy-unit {
    flex: 1 1 0; min-width: 0; max-width: 33.3%;
    padding: 2px 1px;
  }
  .enemies-wrap.multi-3 .enemy-unit > svg { max-height: 54px; max-width: 50px; }
  .enemies-wrap.multi-3 .unit-hp-wrap { width: 100%; max-width: 66px; }
  .enemies-wrap.multi-3 .unit-name { font-size: 0.58rem; max-width: 100%; }
  .enemies-wrap.multi-3 .enemy-intent {
    font-size: 0.62rem; line-height: 1.1; white-space: normal;
    text-align: center; flex-wrap: wrap; justify-content: center; max-width: 100%;
  }
  .enemies-wrap.multi-3 .intent-svg { width: 17px; height: 17px; }
}
@media (max-width: 520px) {
  .battle-stage { padding-left: max(12px, var(--safe-l)); padding-right: max(12px, var(--safe-r)); }
  #sts-topbar .tb-left, #sts-topbar .tb-center, #sts-topbar .tb-right { gap: 4px; }
  #sts-topbar .tb-stat { font-size: 0.7rem; gap: 2px; white-space: nowrap; }
  #tb-hero-name { max-width: 56px; overflow: hidden; text-overflow: ellipsis; }
}
/* 沉睡意圖樣式 */
.enemy-intent.intent-sleep { color: #a5b4fc; text-shadow: 0 2px 8px rgba(99, 102, 241, 0.72); }
)CSS";
}

void writeHTMLBody(std::ofstream& out) {
    out << R"HTML(
<!-- 頂部常駐資訊列 -->
<header id="sts-topbar">
  <div class="tb-left">
    <div class="tb-stat"><span id="tb-hero-ico">⚔️</span> <span id="tb-hero-name">DES</span></div>
    <button class="tb-stat tb-asc" id="tb-asc-badge" title="查看難度規則" onclick="openDifficultyInfo()"></button>
    <div class="tb-stat tb-hp">❤️ <span id="tb-hp">70/70</span></div>
    <div class="tb-stat tb-gold">💰 <span id="tb-gold">99</span></div>
    <div class="tb-potions" id="tb-potions" title="藥水欄位（共 3 欄）"></div>
  </div>
  <div class="tb-center">
    <div class="tb-stat">🪜 <span id="tb-floor">第 0 層</span></div>
    <div class="tb-stat" style="color:#94a3b8;font-size:0.88rem;">⏱️ <span id="tb-timer">00:00</span></div>
    <div class="tb-saved" id="tb-saved">遊戲已保存</div>
  </div>
  <div class="tb-right">
    <button class="tb-icon-btn" title="檢視地圖" onclick="toggleMapOverlay()">🗺️</button>
    <button class="tb-icon-btn" id="tb-deck-btn" title="檢視牌組" onclick="openPileModal('deck')">🃏<span class="tb-deck-count" id="tb-deck-cnt">10</span></button>
    <button class="tb-icon-btn" id="tb-bgm-btn" title="背景音樂開關" onclick="toggleBgmMute()">🔊</button>
    <button class="tb-icon-btn" id="tb-fs-btn" title="切換全螢幕" onclick="toggleFullscreen()">⛶</button>
    <button class="tb-icon-btn" title="遊戲設定" onclick="openSettingsModal()">⚙️</button>
  </div>
</header>

<!-- 主頁／選角專用全螢幕按鈕、手機橫屏提示與通知 -->
<button id="btn-fs-float" onclick="toggleFullscreen()" title="切換全螢幕模式">⛶ 全螢幕</button>
<div id="fs-mobile-banner" onclick="toggleFullscreen()">
  <span>⛶ 點此進入全螢幕（隱藏瀏覽器工具列）</span>
  <button class="fs-banner-x" onclick="event.stopPropagation();dismissFsBanner();" title="關閉提示">✕</button>
</div>
<div id="fs-toast"></div>

<!-- 遺物列 -->
<div id="sts-relic-bar"></div>

<!-- 回合切換過場橫幅 -->
<div id="turn-banner">
  <div id="tb-banner-main">戰鬥開始</div>
  <div id="tb-banner-sub">第 1 回合</div>
</div>

<!-- 拖曳指向箭頭與浮動卡牌層 -->
<div id="drag-layer">
  <svg id="drag-arrow-svg" width="100%" height="100%" style="position:absolute;inset:0;overflow:visible;"></svg>
  <div id="drag-ghost-wrap" style="position:absolute;inset:0;"></div>
</div>

<!-- 敵人懸停與狀態長按堆疊資訊卡 (仿圖1) -->
<div id="sts-info-popup"></div>
<!-- 藥水操作彈出選單與投擲目標提示 -->
<div id="potion-menu"></div>
<div id="potion-target-banner" onclick="cancelPotionTarget()">🎯 點擊 1 名敵人投擲藥水（點此取消）</div>

<!-- 0. 遊戲主頁 (Title Screen) -->
<section id="scr-home" class="screen active">
  <div class="home-bg-svg" id="home-bg-svg"></div>
  <div class="home-title-box">
    <div class="home-logo">CRYPTO<br>SPIRE</div>
    <div class="home-subtitle">密碼學尖塔</div>
    <div class="home-splash" id="home-splash">塔頂有著神秘的主人...</div>
  </div>
  <nav class="home-menu">
    <button class="home-menu-btn continue-item" id="home-btn-continue" style="display:none;" onclick="loadSavedGame()">
      <span>▶ 繼續遊戲</span>
      <span class="home-save-meta" id="home-save-meta"></span>
    </button>
    <button class="home-menu-btn" onclick="goToCharacterSelect()">⚔️ 開始遊戲</button>
    <button class="home-menu-btn" onclick="openTutorial()">🎓 新手教學</button>
    <button class="home-menu-btn" onclick="openHomeCompendium()">📖 百科大全</button>
    <button class="home-menu-btn" onclick="openHomeStats()">🏆 遊玩紀錄</button>
    <button class="home-menu-btn" onclick="openSettingsModal()">⚙️ 遊戲設定</button>
  </nav>
  <div class="home-version">CRYPTO SPIRE · v1.4.0</div>
</section>

<dialog id="beta-info-dialog" class="beta-info-dialog">
  <h2 id="beta-info-title"></h2>
  <div id="beta-info-body"></div>
  <form method="dialog"><button class="action-btn">關閉</button></form>
</dialog>

<!-- 1. 角色選擇畫面 -->
<section id="scr-select" class="screen">
  <div class="spire-bg-art" id="spire-bg-art"></div>
  <div class="select-watermark" id="select-watermark">CRYPTO<br>SPIRE</div>
  <div id="select-portrait"></div>

  <div id="select-info">
    <div id="sel-name">DES 衛士</div>
    <div class="sel-stats">
      <span style="color:#f87171;">❤️ 生命：<span id="sel-hp">70/70</span></span>
      <span style="color:#fbbf24;">💰 金幣：<span id="sel-gold">99</span></span>
      <span style="color:#7dd3fc;">🪜 <span id="sel-rounds">16 層</span></span>
    </div>
    <div class="sel-desc" id="sel-desc"></div>
    <div class="sel-relic-box">
      <div class="sel-relic-icon" id="sel-relic-ico">🔥</div>
      <div>
        <div class="sel-relic-name" id="sel-relic-name"></div>
        <div class="sel-relic-desc" id="sel-relic-desc"></div>
      </div>
    </div>
    <div id="sel-asc-row" class="sel-asc-row"></div>
  </div>

  <div class="select-prompt" id="select-prompt">選擇你的角色</div>
  <div class="stone-row" id="stone-row"></div>

  <button class="ribbon-btn ribbon-left" onclick="returnToHome()">返回</button>
  <button class="ribbon-btn ribbon-right" id="btn-embark" style="display:none;" onclick="embarkGame()">啟程</button>
</section>

<!-- 2. 初始祝福畫面 -->
<section id="scr-neow" class="screen">
  <div class="dungeon-scene">
    <div class="dungeon-pillars"></div>
    <div class="dungeon-floor"></div>
    <div id="neow-hero"></div>
    <div id="neow-whale"></div>
    <div class="speech-bubble" id="neow-speech">你好……</div>
    <div class="neow-choices" id="neow-choices"></div>
  </div>
</section>

<!-- 3. 羊皮紙地圖畫面 -->
<div id="act-intro" role="status" aria-hidden="true">
  <div class="act-intro-frame">
    <p id="act-intro-chapter"></p>
    <h2 id="act-intro-name"></h2>
  </div>
</div>
<section id="scr-act-transition" class="screen" aria-hidden="true"></section>
<section id="scr-map" class="screen">
  <div class="map-shell">
    <div class="parchment-wrap" id="main-parchment">
      <div class="map-canvas" id="main-map-canvas"></div>
    </div>
    <div class="map-legend" data-map-legend="1">
      <h3>圖例</h3>
      <div class="legend-list"></div>
    </div>
  </div>
  <button class="ribbon-btn ribbon-left" id="btn-return-loot" hidden onclick="returnToBattleLoot()">↩ 返回戰鬥獎勵</button>
  <button class="ribbon-btn ribbon-left" id="btn-return-shop" style="display:none;" onclick="returnToShop()">💰 返回商店</button>
</section>

<!-- 地圖檢視覆蓋層 -->
<div id="map-overlay">
  <div class="map-shell">
    <div class="parchment-wrap" id="ov-parchment">
      <div class="map-canvas" id="ov-map-canvas"></div>
    </div>
    <div class="map-legend" data-map-legend="1">
      <h3>圖例</h3>
      <div class="legend-list"></div>
    </div>
  </div>
  <button class="ribbon-btn ribbon-left" onclick="toggleMapOverlay(false)">返回</button>
</div>

<aside id="combat-tutorial" class="combat-tutorial" aria-label="實戰教學" hidden>
  <div aria-live="polite">
    <h2></h2>
    <p></p>
  </div>
  <div class="combat-tutorial-controls">
    <div class="tutorial-tour-buttons">
      <button class="action-btn tutorial-back" onclick="backTutorialTour()">上一步</button>
      <button class="action-btn primary tutorial-next" onclick="advanceTutorialTour()">下一步</button>
      <button class="action-btn" onclick="advanceTutorialTour(true)">跳到出牌</button>
    </div>
    <div class="tutorial-role-buttons" hidden>
      <button class="action-btn" onclick="openTutorial('DES')">練習 DES</button>
      <button class="action-btn" onclick="openTutorial('3DES')">練習 3DES</button>
    </div>
    <button class="action-btn" onclick="exitToTitle(false)">返回首頁</button>
  </div>
</aside>

<!-- 4. 戰鬥畫面 -->
<section id="scr-combat" class="screen">
  <div class="dungeon-scene">
    <div class="dungeon-pillars"></div>
    <div id="void-fx-layer" aria-hidden="true">
      <canvas id="void-noise-canvas"></canvas>
      <div class="void-scanline-layer"></div>
      <div id="void-glitch-windows"></div>
    </div>
    <div id="lee-fx-layer" aria-hidden="true">
      <canvas id="lee-fx-canvas"></canvas>
    </div>
    <div class="dungeon-floor"></div>

    <div id="drag-drop-zone">拖曳到此處放開即可打出卡牌</div>

    <div class="battle-stage" id="battle-stage">
      <div class="hero-side">
        <div class="hero-unit" id="hero-unit">
          <div class="hero-mech-bar" id="hero-mech-bar"></div>
          <div id="hero-sprite"></div>
          <div class="unit-hp-wrap" id="hero-hp-wrap">
            <div class="unit-hp-track">
              <div class="unit-hp-fill" id="hero-hp-fill" style="width:100%"></div>
              <div class="unit-hp-txt" id="hero-hp-txt">75/75</div>
            </div>
            <div class="hp-block-shield" id="hero-block-shield">
              <svg viewBox="0 0 28 30" aria-hidden="true">
                <defs><linearGradient id="gHpBlk" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#7dd3fc"/><stop offset="48%" stop-color="#0ea5e9"/><stop offset="100%" stop-color="#0369a1"/></linearGradient></defs>
                <path d="M14 2 L25 6 V15.5 C25 21.5 20 26 14 28.2 C8 26 3 21.5 3 15.5 V6 Z" fill="url(#gHpBlk)" stroke="#e0f2fe" stroke-width="2" stroke-linejoin="round"/>
              </svg>
              <span class="hp-block-val" id="hero-block-val">0</span>
            </div>
          </div>
          <div class="unit-badges" id="hero-badges"></div>
        </div>
        <div id="combat-pet" class="combat-pet" hidden>
          <div id="pet-intent" class="pet-intent"></div>
          <div id="pet-sprite"></div>
          <div id="pet-health" class="pet-health"></div>
        </div>
      </div>

      <div class="enemies-wrap" id="enemies-wrap"></div>
    </div>

    <div class="energy-orb" id="energy-orb">3/3</div>
    <button class="pile-btn" id="btn-draw-pile" title="檢視抽牌堆" onclick="openPileModal('draw')">
      <svg width="56" height="58" viewBox="0 0 60 62">
        <rect x="13" y="8" width="36" height="44" rx="5" fill="#451a03" stroke="#b45309" stroke-width="2" transform="rotate(-7 31 30)"/>
        <rect x="11" y="9" width="36" height="44" rx="5" fill="#78350f" stroke="#d97706" stroke-width="2" transform="rotate(-2 29 31)"/>
        <rect x="12" y="10" width="36" height="44" rx="5" fill="#d6c3a5" stroke="#92400e" stroke-width="2.4"/>
        <path d="M19 20 H41 M19 28 H39 M19 36 H35" stroke="#78350f" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="30" cy="44" r="3.5" fill="#b45309"/>
      </svg>
      <span class="pile-lbl">抽牌堆</span>
      <span class="pile-badge" id="draw-count">0</span>
    </button>

    <div class="hand-fan" id="hand-fan"></div>

    <button id="btn-end-turn" onclick="endPlayerTurn()">
      <svg class="end-turn-svg" viewBox="0 0 160 50" preserveAspectRatio="none">
        <defs>
          <linearGradient id="gEndTurn" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#355b68"/>
            <stop offset="50%" stop-color="#22414c"/>
            <stop offset="100%" stop-color="#142931"/>
          </linearGradient>
        </defs>
        <polygon class="end-turn-rim" points="14,3 146,3 157,25 146,47 14,47 3,25" fill="url(#gEndTurn)" stroke="#b8a88a" stroke-width="2.8" stroke-linejoin="round"/>
        <polygon points="17,7 143,7 151,25 143,43 17,43 9,25" fill="none" stroke="rgba(254,243,199,0.28)" stroke-width="1.2"/>
      </svg>
      <span class="end-turn-txt">結束回合</span>
    </button>
    <button class="pile-btn" id="btn-exhaust-pile" title="檢視消耗牌堆" onclick="openPileModal('exhaust')">
      <svg width="46" height="46" viewBox="0 0 50 50">
        <rect x="11" y="9" width="28" height="34" rx="4" fill="#18181b" stroke="#7e22ce" stroke-width="2" transform="rotate(-8 25 26)"/>
        <rect x="12" y="9" width="28" height="34" rx="4" fill="#2e1065" stroke="#c084fc" stroke-width="2.2"/>
        <path d="M25 16 C29 21 31 25 29 30 C27 33 23 33 21 30 C19 26 22 21 25 16 Z" fill="#e879f9"/>
        <path d="M25 22 C27 25 27 28 25 30 C23 28 23 25 25 22 Z" fill="#fef08a"/>
      </svg>
      <span class="pile-lbl">消耗堆</span>
      <span class="pile-badge" id="exhaust-count" style="background:radial-gradient(circle at 35% 30%,#a855f7,#581c87);min-width:21px;height:21px;font-size:0.75rem;">0</span>
    </button>
    <button class="pile-btn" id="btn-discard-pile" title="檢視棄牌堆" onclick="openPileModal('discard')">
      <svg width="56" height="58" viewBox="0 0 60 62">
        <rect x="11" y="8" width="36" height="44" rx="5" fill="#1c1916" stroke="#595043" stroke-width="2" transform="rotate(8 29 30)"/>
        <rect x="13" y="9" width="36" height="44" rx="5" fill="#2c2722" stroke="#786c5a" stroke-width="2" transform="rotate(3 31 31)"/>
        <rect x="12" y="10" width="36" height="44" rx="5" fill="#3a342d" stroke="#a6977c" stroke-width="2.4"/>
        <path d="M22 24 L38 40 M38 24 L22 40" stroke="#82bacc" stroke-width="2.8" stroke-linecap="round" opacity="0.82"/>
      </svg>
      <span class="pile-lbl">棄牌堆</span>
      <span class="pile-badge" id="discard-count" style="background:radial-gradient(circle at 35% 30%,#4fa0b8,#1f4e5e);">0</span>
    </button>
  </div>
</section>

<!-- 5. 寶箱畫面 (點擊打開後切到好好搜刮！) -->
<section id="scr-chest" class="screen">
  <div class="dungeon-scene">
    <div class="dungeon-pillars"></div>
    <div class="dungeon-floor"></div>
    <div id="chest-hero" style="position:absolute;left:18%;bottom:31%;z-index:10;"></div>
    <button id="chest-stage-btn" onclick="openChestLoot()" title="點擊打開寶箱"></button>
    <div class="loot-tip">點擊寶箱打開財寶！</div>
  </div>
</section>

<!-- 6. 原版「好好搜刮！」戰利品 / 寶箱獎勵清單 (仿新圖1) -->
<section id="scr-loot" class="screen">
  <div class="dungeon-scene">
    <div class="dungeon-pillars"></div>
    <div class="dungeon-floor"></div>
    <div id="loot-hero-bg" style="position:absolute;left:16%;bottom:30%;opacity:0.45;pointer-events:none;"></div>
    <div class="loot-backdrop">
      <div class="loot-ribbon" id="loot-ribbon-title">好好搜刮！</div>
      <div class="loot-box" id="loot-list"></div>
    </div>
    <button class="loot-skip-arrow" id="loot-proceed-btn" onclick="leaveLoot()">略過獎勵</button>
    <div class="loot-tip">小提示：拖曳卡牌到敵人或場中央即可打出；點擊右上角設定可隨時儲存並退出。</div>
  </div>
</section>

<!-- 7. 休息營火 -->
<section id="scr-rest" class="screen">
  <div class="dungeon-scene">
    <div class="dungeon-pillars"></div><div class="dungeon-floor"></div>
    <div class="room-center">
      <div class="sts-panel">
        <h2>🔥 營火休息</h2>
        <p style="color:#cbd5e1;margin-bottom:18px;">在微暖的火光旁休整，選擇一項行動：</p>
        <div style="display:flex;gap:16px;justify-content:center;flex-wrap:wrap;">
          <button class="action-btn primary" onclick="restHeal()">❤️ 休息（回復 30% 生命）</button>
          <button class="action-btn" onclick="openUpgradeModal()">⚒️ 鍛造（升級 1 張卡牌）</button>
        </div>
      </div>
    </div>
  </div>
</section>

<!-- 8. 商人商店（原版地毯排版：上排 2攻2技1能｜左下 2無色｜下中 3遺物/3藥水｜右下移除服務） -->
<section id="scr-shop" class="screen">
  <div class="dungeon-scene">
    <div class="dungeon-pillars"></div><div class="dungeon-floor"></div>
    <div class="shop-stage">
      <div class="shop-fit-shell" id="shop-fit-shell">
        <div class="shop-carpet">
          <div class="shop-not-for-sale">NOT FOR SALE</div>
          <div class="shop-row-top" id="shop-class-cards"></div>
          <div class="shop-row-bot">
            <div class="shop-colorless-wrap" id="shop-colorless"></div>
            <div class="shop-mid-rack">
              <div class="shop-icon-row" id="shop-relics"></div>
              <div class="shop-icon-row" id="shop-potions"></div>
            </div>
            <div class="shop-remove-slot" id="shop-remove-slot"></div>
          </div>
        </div>
      </div>
    </div>
    <button class="shop-leave-ribbon" onclick="leaveShop()">離開</button>
    <label class="upgrade-toggle-label shop-up-toggle shop-up-floating">
      <input type="checkbox" id="chk-shop-upgrade" onchange="renderShop()">
      <span>顯示鍛造後效果</span>
    </label>
  </div>
</section>

<!-- 9. 不明事件（雙欄 CG 插圖＋卡牌獎勵即時預覽） -->
<section id="scr-event" class="screen">
  <div class="dungeon-scene">
    <div class="dungeon-pillars"></div><div class="dungeon-floor"></div>
    <div class="room-center">
      <div class="event-book-panel">
        <div class="event-header-bar">
          <h2 id="ev-title">不明事件</h2>
          <span style="font-size:0.82rem;color:#94a3b8;font-weight:700;">神秘遭遇</span>
        </div>
        <div class="event-body-grid">
          <div class="ev-cg-frame" id="ev-cg-frame"></div>
          <div>
            <p id="ev-story" style="color:#e2e8f0;line-height:1.72;font-size:0.98rem;margin:0 0 18px;"></p>
            <div id="ev-opts" style="display:flex;flex-direction:column;gap:10px;"></div>
            <div id="ev-result" style="display:none;margin-top:8px;"></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</section>
<div id="ev-hover-card-pop"></div>

<!-- 10. 結局畫面 -->
<section id="scr-end" class="screen">
  <div class="dungeon-scene">
    <div class="dungeon-pillars"></div><div class="dungeon-floor"></div>
    <div class="room-center">
      <div class="sts-panel" style="max-width:620px;">
        <h2 id="end-title" style="font-size:2rem;"></h2>
        <p id="end-sub" style="color:#d4c6ab;margin:12px 0 20px;line-height:1.7;"></p>
        <div id="end-cipher" style="font-family:var(--sts-serif);background:#171411;padding:12px 14px;border-radius:6px;border:1.5px solid #9e8252;color:#ebd07f;margin-bottom:20px;word-break:break-all;box-shadow:inset 0 2px 8px rgba(0,0,0,0.75);"></div>
        <div style="display:flex;gap:14px;justify-content:center;flex-wrap:wrap;">
          <button class="action-btn primary" onclick="exitToTitle(true);goToCharacterSelect();">再玩一局</button>
          <button class="action-btn" onclick="exitToTitle(true)">返回主頁</button>
        </div>
      </div>
    </div>
  </div>
</section>

<section id="scr-tower-epilogue" class="screen" aria-label="塔頂演出">
  <div class="tower-scene" id="tower-scene">
    <h2 id="tower-scene-title">終焉「CodeName:Lee」</h2>
    <div id="tower-hero" aria-hidden="true"></div>
    <div id="tower-lee" aria-hidden="true"></div>
    <div class="tower-impact" aria-hidden="true"></div>
    <div class="tower-dialog" id="tower-dialog" aria-live="polite">
      <div class="td-speaker">終焉「CodeName:Lee」</div>
      <div class="td-text" id="tower-dialog-text"></div>
    </div>
    <button class="tower-skip-btn" id="tower-skip-btn" onclick="skipTowerEpilogue()">略過演出 ⏭</button>
  </div>
</section>

<!-- 通用卡牌彈窗 (含火堆鍛造確認預覽 + 下標升級變化開關) -->
<div class="modal-bg" id="card-modal" onclick="if(event.target===this && !modalMandatory)closeCardModal()">
  <div class="modal-inner">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
      <h3 id="modal-title" style="color:#fde047;">牌組</h3>
      <button class="action-btn" id="modal-close-btn" onclick="closeCardModal()">關閉</button>
    </div>
    <div class="card-pick-row" id="modal-cards"></div>
    <div id="modal-forge-preview" style="display:none;"></div>
    <div class="modal-footer-bar" id="modal-footer">
      <label class="upgrade-toggle-label">
        <input type="checkbox" id="chk-show-upgrade" onchange="onToggleUpgradePreview()">
        <span>顯示升級前後變化</span>
      </label>
      <span style="font-size:0.82rem;color:#94a3b8;">（亦可直接點擊單張卡牌檢視升級詳情）</span>
    </div>
  </div>
</div>

<!-- 主頁遊玩紀錄彈窗 -->
<div class="modal-bg" id="stats-modal" onclick="if(event.target===this)closeStatsModal()">
  <div class="settings-box" style="width:min(480px,92vw);text-align:left;">
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <h2 style="color:#fde047;">🏆 遊玩紀錄</h2>
      <button class="action-btn" onclick="closeStatsModal()">關閉</button>
    </div>
    <div id="stats-body" style="color:#e2e8f0;line-height:1.8;font-size:0.95rem;margin-top:6px;"></div>
  </div>
</div>

<!-- 設定選單彈窗 (支援音量控制 / 返回戰鬥 / 百科大全 / 儲存並退出 SL / 放棄) -->
<div class="modal-bg" id="settings-modal" onclick="if(event.target===this)closeSettingsModal()">
  <div class="settings-box">
    <h2 style="color:#fde047;margin-bottom:2px;">⚙️ 遊戲設定</h2>
    <p id="settings-hint" style="font-size:0.84rem;color:#94a3b8;margin-bottom:2px;"></p>
    <div class="settings-audio-box">
      <div class="settings-audio-head">
        <span>🎵 背景音樂音量</span>
        <span id="set-bgm-val" class="settings-audio-val">70%</span>
      </div>
      <div class="settings-audio-ctrl">
        <button class="settings-mute-btn" id="btn-bgm-mute" onclick="toggleBgmMute()" title="靜音／取消靜音">🔊</button>
        <input type="range" id="rng-bgm-vol" class="bgm-slider" min="0" max="100" step="1" value="70" oninput="onBgmVolumeInput(this.value)">
      </div>
    </div>
    <button class="action-btn primary" id="btn-set-resume" onclick="closeSettingsModal()">返回遊戲</button>
    <button class="action-btn" id="btn-set-fast" onclick="toggleFastMode()">⚡ 極速戰鬥：關閉</button>
    <button class="action-btn" id="btn-set-fs" onclick="toggleFullscreen()">⛶ 切換全螢幕模式</button>
    <button class="action-btn" onclick="openCompendiumFromSettings()">📖 百科大全</button>
    <button class="action-btn" id="btn-set-save" onclick="saveAndQuit()">💾 儲存並退出</button>
    <button class="action-btn danger" id="btn-set-abandon" onclick="abandonRun()">🏳️ 放棄這局</button>
  </div>
</div>

<!-- 百科大全彈窗 (卡牌百科 + 遺物百科) -->
<div class="modal-bg" id="compendium-modal" onclick="if(event.target===this)closeCompendiumModal()">
  <div class="modal-inner" style="width:min(1040px,95vw);">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <h3 style="color:#fde047;">📖 百科大全</h3>
      <button class="action-btn" onclick="closeCompendiumModal()">關閉</button>
    </div>
    <div class="comp-mode-bar">
      <button class="comp-mode-btn active" id="comp-mode-cards" onclick="switchCompMode('cards')">🃏 卡牌百科</button>
      <button class="comp-mode-btn" id="comp-mode-relics" onclick="switchCompMode('relics')">🏺 遺物百科</button>
      <button class="comp-mode-btn" id="comp-mode-potions" onclick="switchCompMode('potions')">🧪 藥水百科</button>
      <button class="comp-mode-btn" id="comp-mode-enemies" onclick="switchCompMode('enemies')">👾 敵人圖鑑</button>
    </div>

    <!-- 卡牌百科頁籤 -->
    <div id="comp-cards-pane">
      <div class="comp-tabs" id="comp-tabs">
        <button class="comp-tab" data-hero="DES" onclick="switchCompTab('DES')">🗝️ DES 衛士</button>
        <button class="comp-tab" data-hero="3DES" onclick="switchCompTab('3DES')">🏰 3DES 堡壘</button>
        <button class="comp-tab" data-hero="AES" onclick="switchCompTab('AES')">💠 AES 矩陣師</button>
        <button class="comp-tab" data-hero="NEUTRAL" onclick="switchCompTab('NEUTRAL')">⚪ 無色卡</button>
        <button class="comp-tab" data-hero="CURSE" onclick="switchCompTab('CURSE')">🕸️ 詛咒卡</button>
      </div>
      <div class="comp-meta-bar">
        <span id="comp-progress">已發現 0 / 0 張</span>
        <span>外框＝角色色 ｜ 內框稀有度：⬜ 白卡(普通) · 🟦 藍卡(罕見) · 🟨 金卡(稀有)</span>
      </div>
      <div class="card-pick-row" id="comp-cards"></div>
      <div class="modal-footer-bar show">
        <label class="upgrade-toggle-label">
          <input type="checkbox" id="chk-comp-upgrade" onchange="renderCompendium()">
          <span>顯示已發現卡牌的升級前後變化</span>
        </label>
      </div>
    </div>

    <!-- 遺物百科頁籤 -->
    <div id="comp-relics-pane" style="display:none;">
      <div class="comp-meta-bar">
        <span id="comp-relic-progress">已發現 0 / 0 件</span>
        <span>分級：初始 · 普通 · 罕見 · 稀有 · 事件 · 商店</span>
      </div>
      <div id="comp-relics-list"></div>
    </div>

    <!-- 藥水百科頁籤 -->
    <div id="comp-potions-pane" style="display:none;">
      <div class="comp-meta-bar">
        <span id="comp-potion-progress">共 17 種藥水</span>
        <span>稀有度：⬜ 普通(65%) · 🟦 罕見(25%) · 🟨 稀有(10%) ｜ 最多攜帶 3 瓶（進階 Lv.2 起限 2 瓶）</span>
      </div>
      <div id="comp-potions-list"></div>
    </div>

    <!-- 敵人圖鑑頁籤 -->
    <div id="comp-enemies-pane" style="display:none;">
      <div class="comp-meta-bar">
        <span id="comp-enemy-progress">已遭遇 0 / 0 種敵人</span>
        <span>記錄冒險中遭遇過的敵人與對應能力（依弱怪／強怪／精英／首領分類）</span>
      </div>
      <div id="comp-enemies-list"></div>
    </div>
  </div>
</div>
)HTML";
}

void writeSVGArtJS(std::ofstream& out) {
    out << R"SVGJS(
function getStoneEmblemSVG(heroId) {
  if (heroId === 'DES') {
    return `<svg width="52" height="52" viewBox="0 0 64 64" fill="none">
      <path d="M16 12L32 6L48 12V32C48 44 39 53 32 57C25 53 16 44 16 32V12Z" stroke="#1e293b" stroke-width="4" fill="rgba(30,41,59,0.12)"/>
      <line x1="32" y1="8" x2="32" y2="55" stroke="#1e293b" stroke-width="3.5" stroke-dasharray="4 3"/>
      <circle cx="24" cy="28" r="4" fill="#1e293b"/><circle cx="40" cy="28" r="4" fill="#1e293b"/>
    </svg>`;
  }
  if (heroId === '3DES') {
    return `<svg width="52" height="52" viewBox="0 0 64 64" fill="none">
      <circle cx="32" cy="22" r="12" stroke="#1e293b" stroke-width="4"/>
      <circle cx="21" cy="40" r="12" stroke="#1e293b" stroke-width="4"/>
      <circle cx="43" cy="40" r="12" stroke="#1e293b" stroke-width="4"/>
    </svg>`;
  }
  return `<svg width="52" height="52" viewBox="0 0 64 64" fill="none">
    <rect x="12" y="12" width="40" height="40" rx="5" stroke="#1e293b" stroke-width="4"/>
    <path d="M25 12V52M39 12V52M12 25H52M12 39H52" stroke="#1e293b" stroke-width="3"/>
    <rect x="26" y="26" width="12" height="12" fill="#1e293b"/>
  </svg>`;
}

function getHeroPortraitSVG(heroId) {
  if (heroId === 'DES') {
    return `<svg viewBox="0 0 420 460" width="100%" height="100%">
      <defs>
        <linearGradient id="gDesHelm" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef08a"/><stop offset="55%" stop-color="#d97706"/><stop offset="100%" stop-color="#78350f"/></linearGradient>
        <linearGradient id="gDesArmor" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#991b1b"/><stop offset="100%" stop-color="#2a0a0a"/></linearGradient>
      </defs>
      <circle cx="240" cy="210" r="170" fill="rgba(245,158,11,0.16)"/>
      <path d="M90 460 C105 320, 145 255, 225 245 C315 240, 365 300, 390 460 Z" fill="url(#gDesArmor)" stroke="#f59e0b" stroke-width="3"/>
      <path d="M115 460 C130 355, 165 305, 220 295 C270 305, 310 355, 330 460 Z" fill="#b45309" opacity="0.55"/>
      <path d="M170 95 C140 120, 125 215, 110 295 C150 250, 180 245, 210 240 Z" fill="#cbd5e1" opacity="0.7"/>
      <path d="M295 85 C340 130, 365 210, 385 280 C340 245, 310 235, 280 235 Z" fill="#94a3b8" opacity="0.65"/>
      <path d="M165 85 L235 125 L315 70 L328 195 L258 272 L172 215 Z" fill="url(#gDesHelm)" stroke="#451a03" stroke-width="5"/>
      <path d="M192 178 L236 196 L220 212 L188 194 Z" fill="#fef08a"/>
      <path d="M266 196 L308 172 L305 194 L274 212 Z" fill="#fef08a"/>
      <circle cx="110" cy="140" r="5" fill="#fb923c"/><circle cx="350" cy="160" r="6" fill="#fde047"/>
    </svg>`;
  }
  if (heroId === '3DES') {
    return `<svg viewBox="0 0 420 460" width="100%" height="100%">
      <defs>
        <linearGradient id="g3Des" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e9d5ff"/><stop offset="50%" stop-color="#7e22ce"/><stop offset="100%" stop-color="#2e1065"/></linearGradient>
      </defs>
      <circle cx="240" cy="210" r="175" fill="rgba(168,85,247,0.18)"/>
      <circle cx="235" cy="195" r="130" stroke="#c084fc" stroke-width="3" stroke-dasharray="12 8" fill="none" opacity="0.5"/>
      <path d="M85 460 L120 265 L235 235 L350 265 L385 460 Z" fill="url(#g3Des)" stroke="#d8b4fe" stroke-width="4"/>
      <path d="M165 110 L235 72 L305 110 L295 235 L235 268 L175 235 Z" fill="#3b0764" stroke="#e9d5ff" stroke-width="5"/>
      <rect x="195" y="162" width="80" height="16" rx="8" fill="#f0abfc"/>
      <circle cx="235" cy="330" r="34" stroke="#f0abfc" stroke-width="5" fill="none"/>
      <circle cx="205" cy="365" r="24" stroke="#c084fc" stroke-width="4" fill="none"/>
      <circle cx="265" cy="365" r="24" stroke="#c084fc" stroke-width="4" fill="none"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 420 460" width="100%" height="100%">
    <defs>
      <linearGradient id="gAes" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#bae6fd"/><stop offset="50%" stop-color="#0284c7"/><stop offset="100%" stop-color="#082f49"/></linearGradient>
    </defs>
    <circle cx="235" cy="215" r="170" fill="rgba(56,189,248,0.18)"/>
    <g stroke="#38bdf8" stroke-width="2" opacity="0.45" transform="translate(85,70)">
      <rect x="0" y="0" width="280" height="280" fill="none"/>
      <path d="M70 0V280M140 0V280M210 0V280M0 70H280M0 140H280M0 210H280"/>
    </g>
    <path d="M110 460 C130 315, 170 250, 235 245 C300 250, 340 315, 360 460 Z" fill="url(#gAes)" stroke="#7dd3fc" stroke-width="3.5"/>
    <polygon points="235,68 305,155 235,250 165,155" fill="#0f172a" stroke="#38bdf8" stroke-width="5"/>
    <polygon points="235,105 275,155 235,205 195,155" fill="#38bdf8" opacity="0.85"/>
    <circle cx="235" cy="155" r="16" fill="#e0f2fe"/>
  </svg>`;
}

function getHeroSpriteSVG(heroId) {
  if (heroId === 'DES') {
    return `<svg width="156" height="168" viewBox="0 0 160 172">
      <defs>
        <linearGradient id="hsHelm" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef3c7"/><stop offset="42%" stop-color="#d97706"/><stop offset="100%" stop-color="#5c2808"/></linearGradient>
        <linearGradient id="hsArmor" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#78716c"/><stop offset="50%" stop-color="#44403c"/><stop offset="100%" stop-color="#1c1917"/></linearGradient>
        <linearGradient id="hsBlade" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#94a3b8"/><stop offset="48%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#cbd5e1"/></linearGradient>
        <linearGradient id="hsCape" x1="0" y1="0" x2="0.2" y2="1"><stop offset="0%" stop-color="#b91c1c"/><stop offset="60%" stop-color="#6b1010"/><stop offset="100%" stop-color="#2b0606"/></linearGradient>
        <radialGradient id="hsEyeG" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fef08a"/><stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/></radialGradient>
      </defs>
      <ellipse cx="68" cy="158" rx="52" ry="11" fill="rgba(0,0,0,0.68)"/>
      <!-- 破損戰士披風與銀髮 -->
      <path d="M46 58 C24 72 14 114 12 148 L28 138 L38 148 L48 136 L58 100 Z" fill="url(#hsCape)" stroke="#1c0808" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M48 34 C30 40 24 62 32 76 L46 66 Z" fill="#cbd5e1" stroke="#334155" stroke-width="1.8"/>
      <!-- 護腿與戰靴 -->
      <path d="M50 100 L40 148 L56 148 L66 112 L78 148 L94 148 L82 100 Z" fill="#7f1d1d" stroke="#160a0a" stroke-width="2.5"/>
      <path d="M42 126 L56 124 L58 150 L38 150 Z M74 126 L88 124 L96 150 L76 150 Z" fill="#292524" stroke="#78716c" stroke-width="2"/>
      <!-- 鍛鐵胸甲與金飾 -->
      <path d="M44 58 L88 58 L83 104 L49 104 Z" fill="url(#hsArmor)" stroke="#0f0c0a" stroke-width="2.6"/>
      <path d="M47 68 Q66 74 85 68 M49 82 Q66 88 83 82" stroke="#d97706" stroke-width="2.2" fill="none"/>
      <path d="M48 94 H84 L81 105 H51 Z" fill="#78350f" stroke="#fbbf24" stroke-width="1.5"/>
      <!-- 層疊肩甲 -->
      <path d="M32 62 C36 46 54 46 60 58 L50 74 L34 70 Z" fill="url(#hsHelm)" stroke="#2b1203" stroke-width="2.2"/>
      <path d="M40 56 L52 62" stroke="#fef3c7" stroke-width="1.6" opacity="0.7"/>
      <!-- 巨劍 -->
      <path d="M74 72 L148 44 L156 48 L150 56 L82 82 Z" fill="url(#hsBlade)" stroke="#1e293b" stroke-width="2.2" stroke-linejoin="round"/>
      <line x1="84" y1="75" x2="146" y2="51" stroke="#fff" stroke-width="1.8" opacity="0.88"/>
      <path d="M70 62 L81 58 L86 84 L75 88 Z" fill="#d97706" stroke="#2b1203" stroke-width="2"/>
      <circle cx="78" cy="73" r="4" fill="#ef4444" stroke="#fef08a" stroke-width="1.2"/>
      <!-- 黃金狼面戰盔 -->
      <path d="M46 20 L66 32 L89 14 L92 48 L70 64 L46 50 Z" fill="url(#hsHelm)" stroke="#2b1203" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M66 32 L70 64" stroke="#78350f" stroke-width="2" opacity="0.65"/>
      <path d="M51 30 L61 28 M76 26 L84 22" stroke="#fef3c7" stroke-width="2" opacity="0.65"/>
      <ellipse cx="76" cy="41" rx="12" ry="7" fill="url(#hsEyeG)"/>
      <path d="M53 40 L64 44 L60 47 Z M70 43 L85 37 L83 44 Z" fill="#fef08a"/>
    </svg>`;
  }
  if (heroId === '3DES') {
    return `<svg width="156" height="168" viewBox="0 0 160 172">
      <defs>
        <linearGradient id="hs3Body" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#9333ea"/><stop offset="48%" stop-color="#4c1d95"/><stop offset="100%" stop-color="#170b2b"/></linearGradient>
        <linearGradient id="hs3Steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#c4b5fd"/><stop offset="35%" stop-color="#5b21b6"/><stop offset="100%" stop-color="#1e1b4b"/></linearGradient>
        <radialGradient id="hs3Glow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#f0abfc" stop-opacity="0.9"/><stop offset="100%" stop-color="#a855f7" stop-opacity="0"/></radialGradient>
      </defs>
      <ellipse cx="74" cy="158" rx="54" ry="11" fill="rgba(0,0,0,0.68)"/>
      <path d="M38 60 C20 84 16 122 18 148 L46 138 L52 102 Z" fill="#2e1065" stroke="#140726" stroke-width="2.4"/>
      <path d="M44 102 L40 150 H60 L62 106 Z M72 106 L74 150 H94 L90 102 Z" fill="#1e1b4b" stroke="#a855f7" stroke-width="2.2"/>
      <!-- 三重重裝胸甲 -->
      <path d="M34 52 L100 52 L92 106 L42 106 Z" fill="url(#hs3Body)" stroke="#140726" stroke-width="2.8"/>
      <path d="M44 66 H90 M48 80 H86 M52 94 H82" stroke="#d8b4fe" stroke-width="2" opacity="0.6"/>
      <path d="M24 54 C30 38 52 38 58 54 L44 74 L26 68 Z" fill="url(#hs3Steel)" stroke="#140726" stroke-width="2.4"/>
      <!-- 聖騎士巨盾 -->
      <path d="M88 46 L136 56 L130 118 L106 136 L82 114 Z" fill="url(#hs3Steel)" stroke="#140726" stroke-width="3"/>
      <path d="M93 53 L129 61 L124 114 L106 128 L88 110 Z" fill="none" stroke="#e9d5ff" stroke-width="2" opacity="0.7"/>
      <circle cx="107" cy="88" r="22" fill="url(#hs3Glow)"/>
      <circle cx="107" cy="88" r="12" fill="none" stroke="#f0abfc" stroke-width="2.6"/>
      <polygon points="107,78 115,88 107,98 99,88" fill="#fae8ff"/>
      <!-- 重裝頭盔與虛無光縫 -->
      <path d="M47 22 L68 10 L89 22 L87 52 L49 52 Z" fill="url(#hs3Steel)" stroke="#140726" stroke-width="2.6"/>
      <path d="M68 10 V52" stroke="#e9d5ff" stroke-width="1.8" opacity="0.5"/>
      <rect x="54" y="33" width="28" height="7" rx="3" fill="#140726"/>
      <rect x="57" y="35" width="22" height="3.5" rx="1.5" fill="#f0abfc"/>
    </svg>`;
  }
  return `<svg width="156" height="168" viewBox="0 0 160 172">
    <defs>
      <linearGradient id="hsAesRobe" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0ea5e9"/><stop offset="50%" stop-color="#0c4a6e"/><stop offset="100%" stop-color="#051c2e"/></linearGradient>
      <radialGradient id="hsAesAura" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#7dd3fc" stop-opacity="0.8"/><stop offset="100%" stop-color="#0284c7" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse cx="70" cy="158" rx="48" ry="10" fill="rgba(0,0,0,0.65)"/>
    <circle cx="118" cy="70" r="32" fill="url(#hsAesAura)"/>
    <!-- 飄逸星陣長袍 -->
    <path d="M32 152 L46 60 L90 60 L106 152 L84 144 L70 156 L54 144 Z" fill="url(#hsAesRobe)" stroke="#071926" stroke-width="2.6"/>
    <path d="M46 60 L32 96 L48 92 Z M90 60 L104 94 L88 92 Z" fill="#0369a1" stroke="#38bdf8" stroke-width="1.6"/>
    <path d="M58 64 L68 148 M78 64 L72 148" stroke="#7dd3fc" stroke-width="1.8" opacity="0.45"/>
    <!-- 棱晶法冠與面具 -->
    <polygon points="68,12 94,39 68,66 42,39" fill="#0b1524" stroke="#38bdf8" stroke-width="3"/>
    <polygon points="68,22 83,39 68,56 53,39" fill="#0284c7" stroke="#bae6fd" stroke-width="1.5"/>
    <circle cx="68" cy="39" r="7" fill="#e0f2fe"/>
    <!-- 懸浮 4x4 秘法晶體矩陣 -->
    <g transform="translate(100,48)">
      <polygon points="18,-6 40,6 40,30 18,42 -4,30 -4,6" fill="rgba(14,165,233,0.22)" stroke="#7dd3fc" stroke-width="2"/>
      <rect x="4" y="4" width="28" height="28" rx="3" fill="rgba(8,47,73,0.85)" stroke="#38bdf8" stroke-width="2"/>
      <path d="M13 4V32 M23 4V32 M4 13H32 M4 23H32" stroke="#7dd3fc" stroke-width="1.5"/>
      <rect x="14" y="14" width="8" height="8" fill="#e0f2fe"/>
    </g>
  </svg>`;
}

function getWhaleSVG() {
  return `<svg viewBox="0 0 460 320" width="100%" height="100%">
    <path d="M460 30 C320 15, 165 25, 95 72 C32 114, 24 195, 68 232 C100 258, 190 272, 460 285 Z" fill="#89a9b3" stroke="#364b54" stroke-width="4"/>
    <path d="M52 192 C145 204, 290 205, 455 186 L455 245 C295 258, 150 248, 66 226 Z" fill="#3a525c"/>
    <path d="M74 205 C155 218, 285 218, 430 204 C330 238, 175 240, 74 205 Z" fill="#9f4f73"/>
    <ellipse cx="105" cy="95" rx="22" ry="18" fill="#3c4c52"/>
    <circle cx="155" cy="78" r="7" fill="#3c4c52"/><circle cx="132" cy="116" r="5" fill="#3c4c52"/>
    <ellipse cx="132" cy="196" rx="11" ry="4" fill="#fde047"/>
    <ellipse cx="195" cy="199" rx="11" ry="4" fill="#fde047"/>
    <ellipse cx="262" cy="197" rx="11" ry="4" fill="#fde047"/>
    <path d="M312 105 L330 148 M305 128 L342 122" stroke="#475569" stroke-width="4" stroke-linecap="round"/>
  </svg>`;
}

function getChestSVG() {
  return `<svg width="190" height="160" viewBox="0 0 190 160">
    <ellipse cx="95" cy="145" rx="74" ry="12" fill="rgba(0,0,0,0.6)"/>
    <rect x="24" y="64" width="142" height="76" rx="8" fill="#78350f" stroke="#f59e0b" stroke-width="4"/>
    <path d="M20 66 C22 26, 168 26, 170 66 Z" fill="#92400e" stroke="#fbbf24" stroke-width="4"/>
    <rect x="24" y="62" width="142" height="12" fill="#d97706"/>
    <rect x="82" y="54" width="26" height="32" rx="5" fill="#fde047" stroke="#78350f" stroke-width="3"/>
    <circle cx="95" cy="68" r="4" fill="#451a03"/>
  </svg>`;
}

const LEE_ORIGINAL_PORTRAIT = 'assets/boss_lee.png';
const LEE_AWAKENED_PORTRAIT = location.protocol === 'file:'
  ? 'assets/boss_lee_awakened.png' : 'assets/boss_lee_awakened.png?v=b2213c52';
const WANG_FORM1_PORTRAIT = 'assets/wang_tiaowu.png';
const WANG_FORM2_PORTRAIT = 'assets/wang_tiaowu_form2.png';

function getEnemySpriteSVG(art, includeLeePortrait = true) {
  if (art === 'boss_wang_form1') {
    return `<img src="${WANG_FORM1_PORTRAIT}" alt="王條悟" style="max-height:132px;width:auto;border-radius:50%;filter:drop-shadow(0 0 12px #ff2a6d);">`;
  }
  if (art === 'boss_wang_form2') {
    return `<img src="${WANG_FORM2_PORTRAIT}" alt="原初之王:王條悟" style="max-height:150px;width:auto;filter:drop-shadow(0 0 10px #ff2a6d) drop-shadow(0 0 18px #00f0ff99);">`;
  }
  if (art === 'slime_blue') {
    return `<svg width="114" height="94" viewBox="0 0 116 96">
      <defs><radialGradient id="sgBlue" cx="36%" cy="28%" r="70%"><stop offset="0%" stop-color="#cbd5e1"/><stop offset="48%" stop-color="#526478"/><stop offset="100%" stop-color="#1a2430"/></radialGradient></defs>
      <ellipse cx="58" cy="84" rx="44" ry="9" fill="rgba(0,0,0,0.65)"/>
      <path d="M14 75 C10 54 24 38 38 30 C46 14 66 12 74 28 C92 34 104 54 100 75 C82 86 32 86 14 75 Z" fill="url(#sgBlue)" stroke="#0f172a" stroke-width="3"/>
      <path d="M22 72 C36 80 78 80 94 72" stroke="rgba(148,163,184,0.4)" stroke-width="3" fill="none"/>
      <path d="M30 40 Q42 26 56 31" stroke="rgba(255,255,255,0.52)" stroke-width="4.5" fill="none" stroke-linecap="round"/>
      <circle cx="72" cy="39" r="3.5" fill="rgba(255,255,255,0.4)"/>
      <ellipse cx="45" cy="57" rx="6" ry="7" fill="#090d16"/><ellipse cx="69" cy="57" rx="6" ry="7" fill="#090d16"/>
      <circle cx="46" cy="55" r="2.6" fill="#38bdf8"/><circle cx="70" cy="55" r="2.6" fill="#38bdf8"/>
      <path d="M51 67 Q57 71 63 67" stroke="#0f172a" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    </svg>`;
  }
  if (art === 'slime_green') {
    return `<svg width="126" height="102" viewBox="0 0 128 104">
      <defs><radialGradient id="sgGreen" cx="35%" cy="28%" r="72%"><stop offset="0%" stop-color="#d9f99d"/><stop offset="48%" stop-color="#65a30d"/><stop offset="100%" stop-color="#1a2e05"/></radialGradient></defs>
      <ellipse cx="64" cy="91" rx="48" ry="10" fill="rgba(0,0,0,0.68)"/>
      <path d="M12 82 C8 54 24 26 48 20 C58 10 74 12 80 24 C102 30 116 54 112 82 C90 94 36 94 12 82 Z" fill="url(#sgGreen)" stroke="#142205" stroke-width="3.2"/>
      <path d="M28 42 Q42 26 58 31" stroke="rgba(236,252,203,0.62)" stroke-width="4.5" fill="none" stroke-linecap="round"/>
      <circle cx="92" cy="52" r="5" fill="#3f6212" opacity="0.65"/><circle cx="30" cy="68" r="4" fill="#3f6212" opacity="0.65"/>
      <ellipse cx="46" cy="50" rx="9" ry="5.5" fill="#7f1d1d" stroke="#1a0505" stroke-width="1.5"/><circle cx="46" cy="50" r="2.6" fill="#fde047"/>
      <ellipse cx="78" cy="46" rx="9" ry="5.5" fill="#7f1d1d" stroke="#1a0505" stroke-width="1.5"/><circle cx="78" cy="46" r="2.6" fill="#fde047"/>
      <ellipse cx="62" cy="67" rx="7.5" ry="4.5" fill="#7f1d1d" stroke="#1a0505" stroke-width="1.4"/><circle cx="62" cy="67" r="2.2" fill="#fca5a5"/>
    </svg>`;
  }
  if (art === 'golem') {
    return `<svg width="130" height="134" viewBox="0 0 136 140">
      <defs><linearGradient id="sgGol" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#78716c"/><stop offset="55%" stop-color="#44403c"/><stop offset="100%" stop-color="#1c1917"/></linearGradient></defs>
      <ellipse cx="68" cy="128" rx="48" ry="10" fill="rgba(0,0,0,0.68)"/>
      <!-- 粗壯石臂與裂岩身軀 -->
      <path d="M18 54 L36 44 L36 104 L16 98 Z M118 54 L100 44 L100 104 L120 98 Z" fill="#292524" stroke="#0c0a09" stroke-width="3"/>
      <polygon points="34,36 68,14 102,36 108,108 68,124 28,108" fill="url(#sgGol)" stroke="#0c0a09" stroke-width="3.2"/>
      <path d="M44 28 L56 54 M92 72 L76 92 M40 88 L56 96" stroke="#f97316" stroke-width="2.4" stroke-linecap="round"/>
      <rect x="44" y="48" width="48" height="16" rx="5" fill="#0c0a09" stroke="#f97316" stroke-width="2"/>
      <circle cx="68" cy="56" r="6" fill="#fb923c"/><circle cx="68" cy="56" r="2.6" fill="#fef08a"/>
    </svg>`;
  }
  if (art === 'phantom') {
    return `<svg width="122" height="134" viewBox="0 0 126 138">
      <defs><linearGradient id="sgPhan" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#4c1d95"/><stop offset="60%" stop-color="#1e1b4b"/><stop offset="100%" stop-color="#090716"/></linearGradient></defs>
      <ellipse cx="63" cy="128" rx="38" ry="8" fill="rgba(0,0,0,0.58)"/>
      <path d="M22 118 C16 62 32 16 63 12 C94 16 110 62 104 118 L86 102 L72 120 L63 106 L52 120 L38 102 Z" fill="url(#sgPhan)" stroke="#0c081c" stroke-width="3"/>
      <path d="M26 70 Q63 86 100 70" stroke="#a855f7" stroke-width="2" fill="none" opacity="0.5"/>
      <!-- 蒼白裂紋面具 -->
      <ellipse cx="63" cy="52" rx="20" ry="25" fill="#e2e8f0" stroke="#1e1b4b" stroke-width="2.5"/>
      <path d="M52 30 L58 44 M72 64 L78 72" stroke="#64748b" stroke-width="1.8"/>
      <ellipse cx="55" cy="50" rx="4.5" ry="6" fill="#090d16"/><ellipse cx="71" cy="50" rx="4.5" ry="6" fill="#090d16"/>
      <circle cx="55" cy="50" r="2" fill="#e879f9"/><circle cx="71" cy="50" r="2" fill="#e879f9"/>
    </svg>`;
  }
  if (art === 'worm') {
    return `<svg width="126" height="96" viewBox="0 0 130 98">
      <defs><linearGradient id="sgWorm" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f43f5e"/><stop offset="55%" stop-color="#9f1239"/><stop offset="100%" stop-color="#4c0519"/></linearGradient></defs>
      <ellipse cx="66" cy="86" rx="50" ry="9" fill="rgba(0,0,0,0.62)"/>
      <!-- 尖塔毛蟲風格：分段甲殼 + 絨毛金棘 + 雙觸鬚 -->
      <path d="M20 76 C16 54 32 42 46 46 C54 34 72 34 80 44 C94 38 112 48 114 70 C106 84 26 86 20 76 Z" fill="url(#sgWorm)" stroke="#2b0712" stroke-width="3"/>
      <path d="M34 54 L44 30 L55 48 L67 24 L80 46 L94 32 L104 54 L92 60 L78 52 L65 60 L50 52 Z" fill="#facc15" stroke="#854d0e" stroke-width="2" stroke-linejoin="round"/>
      <path d="M24 54 C10 34 22 18 36 22 M32 50 C24 30 34 16 46 20" stroke="#38bdf8" stroke-width="3" fill="none" stroke-linecap="round"/>
      <circle cx="30" cy="64" r="4.5" fill="#090d16"/><circle cx="31" cy="63" r="1.6" fill="#fef08a"/>
      <path d="M36 78 V68 M54 80 V70 M72 80 V70 M90 78 V68" stroke="#2b0712" stroke-width="2.5" opacity="0.5"/>
    </svg>`;
  }
  if (art === 'leech') {
    return `<svg width="124" height="112" viewBox="0 0 128 116">
      <defs><radialGradient id="sgLeech" cx="50%" cy="42%" r="58%"><stop offset="0%" stop-color="#9333ea"/><stop offset="60%" stop-color="#4c1d95"/><stop offset="100%" stop-color="#1a0933"/></radialGradient></defs>
      <ellipse cx="64" cy="104" rx="40" ry="8" fill="rgba(0,0,0,0.58)"/>
      <!-- 鋸齒蝠翼與獠牙吸盤 -->
      <path d="M10 46 C22 22 44 26 52 44 L64 26 L76 44 C84 26 106 22 118 46 L102 68 L88 58 L78 76 L64 92 L50 76 L40 58 L26 68 Z" fill="url(#sgLeech)" stroke="#140726" stroke-width="3" stroke-linejoin="round"/>
      <path d="M24 44 L44 52 M104 44 L84 52" stroke="#c084fc" stroke-width="2" opacity="0.55"/>
      <circle cx="54" cy="54" r="5.5" fill="#be123c" stroke="#140726" stroke-width="1.5"/><circle cx="54" cy="54" r="2.2" fill="#fef08a"/>
      <circle cx="74" cy="54" r="5.5" fill="#be123c" stroke="#140726" stroke-width="1.5"/><circle cx="74" cy="54" r="2.2" fill="#fef08a"/>
      <path d="M52 70 L57 78 L64 70 L71 78 L76 70" stroke="#f8fafc" stroke-width="2.4" fill="none" stroke-linejoin="round"/>
    </svg>`;
  }
  if (art === 'hound') {
    return `<svg width="136" height="116" viewBox="0 0 140 120">
      <defs><linearGradient id="sgHound" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#b91c1c"/><stop offset="55%" stop-color="#7f1d1d"/><stop offset="100%" stop-color="#2b0707"/></linearGradient></defs>
      <ellipse cx="70" cy="108" rx="52" ry="9" fill="rgba(0,0,0,0.65)"/>
      <path d="M22 98 L34 54 L68 46 L104 38 L122 56 L110 74 L94 68 L98 100 L82 100 L78 76 L50 78 L42 100 Z" fill="url(#sgHound)" stroke="#1a0505" stroke-width="3" stroke-linejoin="round"/>
      <path d="M46 48 L56 36 L66 46 L76 34 L86 42" stroke="#fca5a5" stroke-width="2.5" fill="none"/>
      <polygon points="94,38 106,14 114,40" fill="#991b1b" stroke="#1a0505" stroke-width="2.4"/>
      <circle cx="102" cy="50" r="4.5" fill="#fef08a"/>
      <path d="M112 62 L126 57 L118 69 Z" fill="#f8fafc" stroke="#1a0505" stroke-width="1.4"/>
    </svg>`;
  }
  if (art === 'sentry') {
    return `<svg width="132" height="142" viewBox="0 0 136 146">
      <defs><linearGradient id="sgSent" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#475569"/><stop offset="50%" stop-color="#1e293b"/><stop offset="100%" stop-color="#090d16"/></linearGradient></defs>
      <ellipse cx="68" cy="134" rx="46" ry="9" fill="rgba(0,0,0,0.68)"/>
      <polygon points="68,10 106,36 102,118 68,132 34,118 30,36" fill="url(#sgSent)" stroke="#090d16" stroke-width="3.5"/>
      <polygon points="68,24 94,42 90,110 68,120 46,110 42,42" fill="#0f172a" stroke="#d97706" stroke-width="2.5"/>
      <rect x="48" y="54" width="40" height="16" rx="4" fill="#991b1b" stroke="#fca5a5" stroke-width="1.6"/>
      <circle cx="68" cy="62" r="6" fill="#fde047"/>
      <path d="M48 86 H88 M52 98 H84" stroke="#64748b" stroke-width="4" stroke-linecap="round"/>
    </svg>`;
  }
  if (art === 'wraith') {
    return `<svg width="124" height="136" viewBox="0 0 128 140">
      <defs><linearGradient id="sgWraith" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#115e59"/><stop offset="55%" stop-color="#0f172a"/><stop offset="100%" stop-color="#042f2e"/></linearGradient></defs>
      <ellipse cx="64" cy="128" rx="38" ry="8" fill="rgba(0,0,0,0.58)"/>
      <path d="M24 120 C18 64 32 16 64 12 C96 16 110 64 104 120 L86 102 L64 122 L42 102 Z" fill="url(#sgWraith)" stroke="#2dd4bf" stroke-width="2.6"/>
      <circle cx="64" cy="52" r="22" fill="#090d16" stroke="#5eead4" stroke-width="2.6"/>
      <path d="M64 36 V52 L76 58" stroke="#fde047" stroke-width="3" fill="none" stroke-linecap="round"/>
      <circle cx="55" cy="50" r="3.5" fill="#f43f5e"/><circle cx="73" cy="50" r="3.5" fill="#f43f5e"/>
    </svg>`;
  }
  if (art === 'verify_golem') {
    return `<svg width="136" height="142" viewBox="0 0 140 146">
      <defs>
        <linearGradient id="sgVg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#92400e"/><stop offset="50%" stop-color="#451a03"/><stop offset="100%" stop-color="#1c1917"/></linearGradient>
      </defs>
      <ellipse cx="70" cy="134" rx="48" ry="9" fill="rgba(0,0,0,0.68)"/>
      <!-- 背後旋轉人工製品符文齒輪光環 -->
      <circle cx="70" cy="54" r="44" fill="none" stroke="#f59e0b" stroke-width="3" stroke-dasharray="10 6" opacity="0.72"/>
      <polygon points="70,12 114,42 106,120 70,134 34,120 26,42" fill="url(#sgVg)" stroke="#fbbf24" stroke-width="3.2" stroke-linejoin="round"/>
      <polygon points="70,26 98,48 92,108 70,118 48,108 42,48" fill="#1c1917" stroke="#d97706" stroke-width="2"/>
      <!-- 校驗核心與雙眼 -->
      <circle cx="70" cy="68" r="17" fill="#78350f" stroke="#fde047" stroke-width="2.5"/>
      <path d="M62 68 L68 74 L80 61" fill="none" stroke="#fef08a" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="48" y="38" width="14" height="6" rx="2" fill="#fde047"/><rect x="78" y="38" width="14" height="6" rx="2" fill="#fde047"/>
      <path d="M18 68 L30 56 L30 92 L18 84 Z M122 68 L110 56 L110 92 L122 84 Z" fill="#b45309" stroke="#fef08a" stroke-width="2"/>
    </svg>`;
  }
  if (art === 'elite_nemesis') {
    return `<svg width="148" height="160" viewBox="0 0 150 162">
      <defs>
        <linearGradient id="sgNem" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#334155"/><stop offset="50%" stop-color="#0f172a"/><stop offset="100%" stop-color="#020617"/></linearGradient>
        <radialGradient id="sgNemAura" cx="50%" cy="42%" r="52%"><stop offset="0%" stop-color="#e2e8f0" stop-opacity="0.34"/><stop offset="100%" stop-color="#020617" stop-opacity="0"/></radialGradient>
      </defs>
      <ellipse cx="75" cy="148" rx="46" ry="9" fill="rgba(0,0,0,0.62)"/>
      <circle cx="75" cy="70" r="64" fill="url(#sgNemAura)"/>
      <!-- 虛影鐮刀 -->
      <path d="M126 18 C92 12 68 28 54 46 C76 34 102 34 120 42 Z" fill="#cbd5e1" stroke="#f8fafc" stroke-width="2"/>
      <line x1="120" y1="22" x2="104" y2="146" stroke="#64748b" stroke-width="4.5" stroke-linecap="round"/>
      <!-- 飄散虛無斗篷 -->
      <path d="M36 142 C28 96 36 42 75 24 C112 42 118 94 112 142 L94 126 L75 144 L56 126 Z" fill="url(#sgNem)" stroke="#94a3b8" stroke-width="2.6" stroke-linejoin="round"/>
      <!-- 蒼白骨面具與雙瞳 -->
      <path d="M56 50 C56 35 64 28 75 28 C86 28 94 35 94 50 C94 64 85 75 75 78 C65 75 56 64 56 50 Z" fill="#f1f5f9" stroke="#1e293b" stroke-width="2.6"/>
      <polygon points="62,50 72,53 64,58" fill="#0f172a"/><polygon points="88,50 78,53 86,58" fill="#0f172a"/>
      <circle cx="67" cy="53" r="2.2" fill="#38bdf8"/><circle cx="83" cy="53" r="2.2" fill="#38bdf8"/>
      <path d="M68 68 V74 M75 68 V76 M82 68 V74" stroke="#334155" stroke-width="2"/>
    </svg>`;
  }
  if (art === 'elite_hunter') {
    return `<svg width="144" height="158" viewBox="0 0 144 158">
      <defs><linearGradient id="sgHunt" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#9f1239"/><stop offset="55%" stop-color="#450a0a"/><stop offset="100%" stop-color="#1a0404"/></linearGradient></defs>
      <ellipse cx="72" cy="146" rx="50" ry="10" fill="rgba(0,0,0,0.68)"/>
      <path d="M36 38 L10 8 L46 28 M108 38 L134 8 L98 28" fill="#be123c" stroke="#1a0404" stroke-width="3"/>
      <polygon points="72,14 118,48 108,136 72,150 36,136 26,48" fill="url(#sgHunt)" stroke="#1a0404" stroke-width="3.5"/>
      <polygon points="72,44 96,70 72,98 48,70" fill="#e11d48" stroke="#fda4af" stroke-width="2.2"/>
      <circle cx="72" cy="70" r="10" fill="#fef08a"/><circle cx="72" cy="70" r="4" fill="#7f1d1d"/>
    </svg>`;
  }
  if (art === 'elite_obelisk') {
    return `<svg width="144" height="158" viewBox="0 0 144 158">
      <defs><linearGradient id="sgObe" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#312e81"/><stop offset="55%" stop-color="#1e1b4b"/><stop offset="100%" stop-color="#09071a"/></linearGradient></defs>
      <ellipse cx="72" cy="146" rx="48" ry="10" fill="rgba(0,0,0,0.68)"/>
      <polygon points="72,6 112,50 102,140 42,140 32,50" fill="url(#sgObe)" stroke="#38bdf8" stroke-width="3.2"/>
      <circle cx="72" cy="64" r="22" fill="#090d16" stroke="#c084fc" stroke-width="3"/>
      <circle cx="72" cy="64" r="10" fill="#38bdf8"/><circle cx="72" cy="64" r="4" fill="#fff"/>
      <path d="M50 104 H94 M56 118 H88" stroke="#7dd3fc" stroke-width="3.2" stroke-linecap="round"/>
    </svg>`;
  }
  if (art === 'boss_colossus') {
    return `<svg width="186" height="196" viewBox="0 0 190 198">
      <defs>
        <linearGradient id="sgBoss" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4c1d95"/><stop offset="45%" stop-color="#1e1b4b"/><stop offset="100%" stop-color="#090714"/></linearGradient>
        <radialGradient id="sgBossCore" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fef08a"/><stop offset="50%" stop-color="#ef4444"/><stop offset="100%" stop-color="#7f1d1d" stop-opacity="0"/></radialGradient>
      </defs>
      <ellipse cx="95" cy="184" rx="74" ry="13" fill="rgba(0,0,0,0.72)"/>
      <polygon points="95,8 166,48 176,144 95,182 14,144 24,48" fill="url(#sgBoss)" stroke="#dc2626" stroke-width="4.5"/>
      <polygon points="95,34 142,64 142,130 95,156 48,130 48,64" fill="#1e1b4b" stroke="#f59e0b" stroke-width="3"/>
      <circle cx="95" cy="94" r="40" fill="url(#sgBossCore)"/>
      <circle cx="95" cy="94" r="24" fill="#090d16" stroke="#ef4444" stroke-width="4"/>
      <polygon points="95,78 106,94 95,110 84,94" fill="#fde047"/>
      <circle cx="60" cy="68" r="7" fill="#ef4444"/><circle cx="130" cy="68" r="7" fill="#ef4444"/>
    </svg>`;
  }
  if (art === 'boss_mitm') {
    return `<svg width="186" height="196" viewBox="0 0 190 198">
      <defs>
        <linearGradient id="sgMitmL" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0284c7"/><stop offset="100%" stop-color="#0c4a6e"/></linearGradient>
        <linearGradient id="sgMitmR" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#c026d3"/><stop offset="100%" stop-color="#581c87"/></linearGradient>
      </defs>
      <ellipse cx="95" cy="184" rx="70" ry="12" fill="rgba(0,0,0,0.7)"/>
      <!-- 雙半劫持斗篷（左藍右紫，中間攔截訊號） -->
      <path d="M95 16 L36 62 L24 172 L95 154 Z" fill="url(#sgMitmL)" stroke="#7dd3fc" stroke-width="3" stroke-linejoin="round"/>
      <path d="M95 16 L154 62 L166 172 L95 154 Z" fill="url(#sgMitmR)" stroke="#f0abfc" stroke-width="3" stroke-linejoin="round"/>
      <!-- 中央攔截稜鏡與面具 -->
      <polygon points="95,30 124,78 95,126 66,78" fill="#090d16" stroke="#fde047" stroke-width="3.2"/>
      <line x1="95" y1="30" x2="95" y2="126" stroke="#e2e8f0" stroke-width="2" stroke-dasharray="4 3"/>
      <circle cx="82" cy="74" r="6" fill="#38bdf8"/><circle cx="108" cy="74" r="6" fill="#f0abfc"/>
      <path d="M22 104 Q56 84 68 96 M168 104 Q134 84 122 96" fill="none" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
  }
  if (art === 'boss_ddos') {
    return `<svg width="186" height="196" viewBox="0 0 190 198">
      <defs>
        <radialGradient id="sgDdosCore" cx="50%" cy="50%" r="52%"><stop offset="0%" stop-color="#fef08a"/><stop offset="45%" stop-color="#f97316"/><stop offset="100%" stop-color="#7c2d12" stop-opacity="0"/></radialGradient>
        <linearGradient id="sgDdosBody" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#9a3412"/><stop offset="55%" stop-color="#450a0a"/><stop offset="100%" stop-color="#180507"/></linearGradient>
      </defs>
      <ellipse cx="95" cy="184" rx="74" ry="12" fill="rgba(0,0,0,0.72)"/>
      <circle cx="95" cy="96" r="76" fill="url(#sgDdosCore)"/>
      <!-- 環繞洪流封包衛星群 -->
      <g fill="#f97316" stroke="#fef08a" stroke-width="2">
        <polygon points="34,42 48,34 52,50 38,56"/><polygon points="156,42 142,34 138,50 152,56"/>
        <polygon points="20,104 34,94 36,112 22,118"/><polygon points="170,104 156,94 154,112 168,118"/>
        <polygon points="44,154 58,144 62,160 48,166"/><polygon points="146,154 132,144 128,160 142,166"/>
      </g>
      <polygon points="95,22 148,54 148,136 95,168 42,136 42,54" fill="url(#sgDdosBody)" stroke="#fb923c" stroke-width="4"/>
      <polygon points="95,44 128,66 128,124 95,146 62,124 62,66" fill="#1c0a0a" stroke="#fde047" stroke-width="2.4"/>
      <path d="M98 56 L78 98 H96 L88 134 L116 88 H98 Z" fill="#fde047" stroke="#f97316" stroke-width="2"/>
    </svg>`;
  }
  // ==================== 第一幕變體「人類之都」原創敵人立繪 ====================
  if (art === 'hc_pickpocket') {
    return `<svg width="116" height="122" viewBox="0 0 120 126">
      <ellipse cx="60" cy="115" rx="38" ry="8" fill="rgba(0,0,0,0.62)"/>
      <path d="M32 108 L40 52 Q60 36 80 52 L88 108 Z" fill="#312e4a" stroke="#141122" stroke-width="3"/>
      <path d="M34 48 Q60 12 86 48 L74 56 H46 Z" fill="#4c1d3d" stroke="#180814" stroke-width="2.6"/>
      <rect x="44" y="42" width="32" height="14" rx="5" fill="#18121f"/>
      <circle cx="53" cy="49" r="3" fill="#fde047"/><circle cx="67" cy="49" r="3" fill="#fde047"/>
      <path d="M22 86 L46 66 L50 73 L28 93 Z" fill="#cbd5e1" stroke="#334155" stroke-width="2"/>
      <circle cx="88" cy="86" r="12" fill="#b45309" stroke="#fde047" stroke-width="2.2"/>
      <text x="88" y="90" text-anchor="middle" font-size="12" font-weight="900" fill="#fef08a">$</text>
    </svg>`;
  }
  if (art === 'hc_crier') {
    return `<svg width="116" height="122" viewBox="0 0 120 126">
      <ellipse cx="60" cy="115" rx="38" ry="8" fill="rgba(0,0,0,0.6)"/>
      <path d="M34 108 L42 54 H78 L86 108 Z" fill="#7c2d12" stroke="#270e07" stroke-width="3"/>
      <circle cx="60" cy="36" r="17" fill="#fde6c4" stroke="#3b1d12" stroke-width="2.6"/>
      <path d="M36 28 Q60 10 84 28 Z" fill="#991b1b" stroke="#facc15" stroke-width="2"/>
      <circle cx="54" cy="36" r="2.6" fill="#0f172a"/><circle cx="66" cy="36" r="2.6" fill="#0f172a"/>
      <path d="M16 58 L46 68 L44 76 L14 82 Z" fill="#eab308" stroke="#713f12" stroke-width="2.4"/>
      <path d="M12 52 Q4 70 12 88 M6 58 Q0 70 6 82" fill="none" stroke="#38bdf8" stroke-width="2.4" stroke-linecap="round"/>
    </svg>`;
  }
  if (art === 'hc_guard') {
    return `<svg width="122" height="128" viewBox="0 0 126 132">
      <ellipse cx="63" cy="120" rx="42" ry="9" fill="rgba(0,0,0,0.65)"/>
      <rect x="42" y="48" width="42" height="64" rx="8" fill="#475569" stroke="#0f172a" stroke-width="3"/>
      <path d="M44 46 C44 20 82 20 82 46 Z" fill="#64748b" stroke="#0f172a" stroke-width="3"/>
      <rect x="50" y="34" width="26" height="7" rx="2" fill="#090d16"/><circle cx="57" cy="37.5" r="2" fill="#facc15"/><circle cx="69" cy="37.5" r="2" fill="#facc15"/>
      <path d="M22 52 L44 46 V92 L33 106 L22 92 Z" fill="#1e3a5f" stroke="#eab308" stroke-width="2.8"/>
      <line x1="94" y1="14" x2="94" y2="112" stroke="#92400e" stroke-width="5" stroke-linecap="round"/>
      <polygon points="94,8 106,30 94,36 82,30" fill="#cbd5e1" stroke="#334155" stroke-width="2"/>
    </svg>`;
  }
  if (art === 'hc_pigeon') {
    return `<svg width="110" height="98" viewBox="0 0 116 102">
      <ellipse cx="58" cy="92" rx="34" ry="7" fill="rgba(0,0,0,0.52)"/>
      <path d="M18 46 Q40 16 62 42 Q82 14 102 44 L80 58 Q60 76 36 60 Z" fill="#94a3b8" stroke="#1e293b" stroke-width="2.8"/>
      <circle cx="48" cy="40" r="14" fill="#cbd5e1" stroke="#1e293b" stroke-width="2.6"/>
      <polygon points="34,40 20,44 35,48" fill="#f59e0b" stroke="#78350f" stroke-width="1.8"/>
      <circle cx="44" cy="38" r="3" fill="#dc2626"/>
      <rect x="50" y="58" width="22" height="14" rx="2" fill="#fef3c7" stroke="#92400e" stroke-width="2"/>
      <path d="M50 58 L61 66 L72 58" fill="none" stroke="#dc2626" stroke-width="2"/>
    </svg>`;
  }
  if (art === 'hc_taxman') {
    return `<svg width="120" height="126" viewBox="0 0 124 130">
      <ellipse cx="62" cy="118" rx="40" ry="8" fill="rgba(0,0,0,0.62)"/>
      <path d="M30 112 L40 50 H84 L94 112 Z" fill="#3f1d45" stroke="#19091c" stroke-width="3"/>
      <circle cx="62" cy="36" r="16" fill="#f5d0a9" stroke="#3b1d12" stroke-width="2.4"/>
      <rect x="44" y="14" width="36" height="14" rx="3" fill="#1e1b4b" stroke="#eab308" stroke-width="2.2"/>
      <rect x="36" y="25" width="52" height="5" rx="2" fill="#1e1b4b"/>
      <circle cx="56" cy="37" r="4" fill="none" stroke="#eab308" stroke-width="2"/><circle cx="68" cy="37" r="4" fill="none" stroke="#eab308" stroke-width="2"/>
      <rect x="20" y="62" width="26" height="32" rx="3" fill="#fef3c7" stroke="#92400e" stroke-width="2.2"/>
      <path d="M25 71 H41 M25 79 H41 M25 87 H37" stroke="#78350f" stroke-width="2"/>
    </svg>`;
  }
  if (art === 'hc_knight') {
    return `<svg width="134" height="142" viewBox="0 0 140 148">
      <ellipse cx="70" cy="136" rx="48" ry="9" fill="rgba(0,0,0,0.68)"/>
      <path d="M34 128 L42 54 H98 L106 128 Z" fill="#cbd5e1" stroke="#1e293b" stroke-width="3.4"/>
      <path d="M52 54 H88 L82 118 H58 Z" fill="#991b1b" stroke="#eab308" stroke-width="2.4"/>
      <path d="M70 64 V104 M58 78 H82" stroke="#fde047" stroke-width="4" stroke-linecap="round"/>
      <path d="M46 52 L50 22 L70 14 L90 22 L94 52 Z" fill="#94a3b8" stroke="#0f172a" stroke-width="3"/>
      <rect x="55" y="34" width="30" height="7" rx="2" fill="#090d16"/><rect x="61" y="36" width="18" height="3" fill="#38bdf8"/>
      <path d="M18 44 L36 32 L40 112 L22 104 Z" fill="#e2e8f0" stroke="#eab308" stroke-width="2.8"/>
      <path d="M104 20 L114 20 L110 112 L100 112 Z" fill="#f8fafc" stroke="#475569" stroke-width="2.4"/>
    </svg>`;
  }
  if (art === 'hc_phisher') {
    return `<svg width="124" height="136" viewBox="0 0 128 140">
      <ellipse cx="64" cy="128" rx="40" ry="8" fill="rgba(0,0,0,0.62)"/>
      <path d="M26 120 L40 50 Q64 38 88 50 L102 120 Z" fill="#1e1b4b" stroke="#a855f7" stroke-width="2.8"/>
      <ellipse cx="64" cy="40" rx="20" ry="24" fill="#f8fafc" stroke="#4c1d95" stroke-width="2.8"/>
      <path d="M48 34 Q56 28 60 36 M68 36 Q72 28 80 34" stroke="#1e1b4b" stroke-width="2.8" fill="none"/>
      <path d="M52 50 Q64 60 76 50" stroke="#dc2626" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M16 74 Q36 52 52 72" stroke="#eab308" stroke-width="3" fill="none"/>
      <path d="M16 74 L12 96 Q20 104 24 94" stroke="#38bdf8" stroke-width="2.6" fill="none"/>
    </svg>`;
  }
  if (art === 'hc_alchemist') {
    return `<svg width="126" height="134" viewBox="0 0 130 138">
      <ellipse cx="65" cy="126" rx="42" ry="8" fill="rgba(0,0,0,0.62)"/>
      <path d="M28 118 L42 50 H88 L102 118 Z" fill="#14532d" stroke="#052e16" stroke-width="3"/>
      <path d="M42 48 Q65 14 88 48 Z" fill="#166534" stroke="#4ade80" stroke-width="2.4"/>
      <circle cx="56" cy="40" r="6" fill="#090d16" stroke="#eab308" stroke-width="2.2"/><circle cx="74" cy="40" r="6" fill="#090d16" stroke="#eab308" stroke-width="2.2"/>
      <circle cx="56" cy="40" r="2.5" fill="#4ade80"/><circle cx="74" cy="40" r="2.5" fill="#4ade80"/>
      <path d="M18 92 C14 76 28 68 32 68 L34 56 H42 L44 68 C48 68 60 76 56 92 Z" fill="#22c55e" stroke="#bbf7d0" stroke-width="2.4"/>
      <circle cx="96" cy="84" r="14" fill="#9333ea" stroke="#e9d5ff" stroke-width="2.4"/>
    </svg>`;
  }
  if (art === 'hc_bell') {
    return `<svg width="130" height="140" viewBox="0 0 134 144">
      <ellipse cx="67" cy="132" rx="44" ry="9" fill="rgba(0,0,0,0.66)"/>
      <path d="M32 124 L42 56 H92 L102 124 Z" fill="#292524" stroke="#a16207" stroke-width="3"/>
      <path d="M40 60 C40 20 94 20 94 60 L102 76 H32 Z" fill="#ca8a04" stroke="#fef08a" stroke-width="3"/>
      <circle cx="67" cy="78" r="8" fill="#451a03" stroke="#fde047" stroke-width="2"/>
      <circle cx="56" cy="46" r="4" fill="#ef4444"/><circle cx="78" cy="46" r="4" fill="#ef4444"/>
      <path d="M22 42 Q12 58 22 74 M112 42 Q122 58 112 74" fill="none" stroke="#fde047" stroke-width="2.6" stroke-linecap="round"/>
    </svg>`;
  }
  if (art === 'hc_thug') {
    return `<svg width="120" height="128" viewBox="0 0 124 132">
      <ellipse cx="62" cy="120" rx="40" ry="8" fill="rgba(0,0,0,0.64)"/>
      <path d="M32 114 L38 50 H86 L92 114 Z" fill="#44403c" stroke="#1c1917" stroke-width="3.2"/>
      <circle cx="62" cy="36" r="17" fill="#d6a57c" stroke="#292524" stroke-width="2.6"/>
      <rect x="44" y="34" width="36" height="14" rx="4" fill="#7f1d1d"/>
      <circle cx="55" cy="31" r="2.6" fill="#0f172a"/><circle cx="69" cy="31" r="2.6" fill="#0f172a"/>
      <path d="M88 30 L114 20 L106 86 L92 84 Z" fill="#78350f" stroke="#fbbf24" stroke-width="2.6"/>
      <circle cx="104" cy="32" r="4" fill="#e2e8f0"/><circle cx="100" cy="44" r="4" fill="#e2e8f0"/>
    </svg>`;
  }
  if (art === 'hc_sniper') {
    return `<svg width="124" height="130" viewBox="0 0 128 134">
      <ellipse cx="64" cy="122" rx="40" ry="8" fill="rgba(0,0,0,0.62)"/>
      <path d="M36 116 L46 52 H84 L94 116 Z" fill="#1e293b" stroke="#0f172a" stroke-width="3"/>
      <path d="M44 46 L64 14 L84 46 Z" fill="#334155" stroke="#38bdf8" stroke-width="2.4"/>
      <circle cx="64" cy="36" r="6" fill="#ef4444" stroke="#fef08a" stroke-width="2"/>
      <line x1="16" y1="68" x2="72" y2="68" stroke="#92400e" stroke-width="6" stroke-linecap="round"/>
      <path d="M30 42 Q12 68 30 94" fill="none" stroke="#eab308" stroke-width="4" stroke-linecap="round"/>
      <line x1="30" y1="42" x2="56" y2="68" stroke="#e2e8f0" stroke-width="1.6"/>
      <line x1="30" y1="94" x2="56" y2="68" stroke="#e2e8f0" stroke-width="1.6"/>
    </svg>`;
  }
  if (art === 'hc_carriage') {
    return `<svg width="144" height="128" viewBox="0 0 148 132">
      <ellipse cx="74" cy="120" rx="58" ry="9" fill="rgba(0,0,0,0.7)"/>
      <rect x="20" y="34" width="108" height="66" rx="8" fill="#334155" stroke="#eab308" stroke-width="3.6"/>
      <rect x="30" y="44" width="88" height="46" rx="4" fill="#1e293b" stroke="#64748b" stroke-width="2"/>
      <rect x="52" y="54" width="44" height="18" rx="3" fill="#090d16" stroke="#f97316" stroke-width="2"/>
      <circle cx="64" cy="63" r="4" fill="#fde047"/><circle cx="84" cy="63" r="4" fill="#fde047"/>
      <circle cx="42" cy="106" r="16" fill="#451a03" stroke="#eab308" stroke-width="3.5"/><circle cx="42" cy="106" r="5" fill="#fde047"/>
      <circle cx="106" cy="106" r="16" fill="#451a03" stroke="#eab308" stroke-width="3.5"/><circle cx="106" cy="106" r="5" fill="#fde047"/>
    </svg>`;
  }
  if (art === 'hc_council_tax' || art === 'hc_council_judge' || art === 'hc_council_herald') {
    const robe = art === 'hc_council_judge' ? '#7f1d1d' : (art === 'hc_council_tax' ? '#1e3a5f' : '#4c1d95');
    const trim = art === 'hc_council_judge' ? '#fde047' : (art === 'hc_council_tax' ? '#38bdf8' : '#f0abfc');
    const sym = art === 'hc_council_judge' ? '⚖️' : (art === 'hc_council_tax' ? '💰' : '📯');
    return `<svg width="114" height="132" viewBox="0 0 118 136">
      <ellipse cx="59" cy="124" rx="36" ry="8" fill="rgba(0,0,0,0.65)"/>
      <path d="M24 118 L36 48 Q59 36 82 48 L94 118 Z" fill="${robe}" stroke="${trim}" stroke-width="3"/>
      <ellipse cx="59" cy="36" rx="18" ry="20" fill="#f8fafc" stroke="${trim}" stroke-width="2.6"/>
      <polygon points="41,24 59,6 77,24" fill="${robe}" stroke="${trim}" stroke-width="2.4"/>
      <circle cx="52" cy="36" r="3" fill="#090d16"/><circle cx="66" cy="36" r="3" fill="#090d16"/>
      <circle cx="59" cy="78" r="15" fill="rgba(15,23,42,0.75)" stroke="${trim}" stroke-width="2.2"/>
      <text x="59" y="84" text-anchor="middle" font-size="16">${sym}</text>
    </svg>`;
  }
  if (art === 'hc_sentinel') {
    return `<svg width="146" height="158" viewBox="0 0 150 162">
      <defs><radialGradient id="sgClockGlow" cx="50%" cy="44%" r="52%"><stop offset="0%" stop-color="#fde047" stop-opacity="0.72"/><stop offset="100%" stop-color="#78350f" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="75" cy="150" rx="52" ry="10" fill="rgba(0,0,0,0.7)"/>
      <circle cx="75" cy="70" r="64" fill="url(#sgClockGlow)"/>
      <polygon points="75,8 122,42 114,138 75,152 36,138 28,42" fill="#292524" stroke="#eab308" stroke-width="4"/>
      <circle cx="75" cy="70" r="34" fill="#0f172a" stroke="#fde047" stroke-width="3.6"/>
      <circle cx="75" cy="70" r="27" fill="none" stroke="#b45309" stroke-width="2" stroke-dasharray="4 5"/>
      <path d="M75 46 V70 L94 78" stroke="#fef08a" stroke-width="4.2" fill="none" stroke-linecap="round"/>
      <line x1="75" y1="104" x2="75" y2="140" stroke="#eab308" stroke-width="4"/>
      <circle cx="75" cy="138" r="10" fill="#f59e0b" stroke="#fef08a" stroke-width="2.4"/>
    </svg>`;
  }
  if (art === 'hc_puppeteer') {
    return `<svg width="144" height="156" viewBox="0 0 148 160">
      <ellipse cx="74" cy="148" rx="48" ry="10" fill="rgba(0,0,0,0.68)"/>
      <line x1="22" y1="30" x2="126" y2="30" stroke="#eab308" stroke-width="5" stroke-linecap="round"/>
      <line x1="74" y1="12" x2="74" y2="48" stroke="#eab308" stroke-width="5" stroke-linecap="round"/>
      <g stroke="#fde047" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.8">
        <line x1="30" y1="30" x2="36" y2="112"/><line x1="118" y1="30" x2="112" y2="112"/>
      </g>
      <path d="M36 140 L48 56 Q74 44 100 56 L112 140 Z" fill="#581c87" stroke="#facc15" stroke-width="3.2"/>
      <ellipse cx="74" cy="48" rx="22" ry="24" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
      <path d="M60 44 L68 48 L60 52 M88 44 L80 48 L88 52" stroke="#991b1b" stroke-width="2.6" fill="none"/>
      <path d="M62 60 Q74 68 86 60" stroke="#7c2d12" stroke-width="2.6" fill="none"/>
    </svg>`;
  }
  if (art === 'hc_puppet') {
    return `<svg width="96" height="108" viewBox="0 0 100 112">
      <ellipse cx="50" cy="102" rx="28" ry="7" fill="rgba(0,0,0,0.58)"/>
      <path d="M34 96 L40 50 H60 L66 96 Z" fill="#78350f" stroke="#fde047" stroke-width="2.5"/>
      <circle cx="50" cy="34" r="15" fill="#fef3c7" stroke="#92400e" stroke-width="2.5"/>
      <circle cx="44" cy="33" r="3" fill="#dc2626"/><circle cx="56" cy="33" r="3" fill="#dc2626"/>
      <path d="M24 58 L40 54 M76 58 L60 54" stroke="#eab308" stroke-width="4" stroke-linecap="round"/>
    </svg>`;
  }
  if (art === 'hc_boss_inquisitor') {
    return `<svg width="186" height="196" viewBox="0 0 190 198">
      <defs>
        <radialGradient id="sgInqAura" cx="50%" cy="42%" r="52%"><stop offset="0%" stop-color="#fde047" stop-opacity="0.55"/><stop offset="55%" stop-color="#991b1b" stop-opacity="0.28"/><stop offset="100%" stop-color="#09070f" stop-opacity="0"/></radialGradient>
        <linearGradient id="sgInqRobe" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#991b1b"/><stop offset="55%" stop-color="#450a0a"/><stop offset="100%" stop-color="#140406"/></linearGradient>
      </defs>
      <ellipse cx="95" cy="184" rx="72" ry="12" fill="rgba(0,0,0,0.74)"/>
      <circle cx="95" cy="86" r="78" fill="url(#sgInqAura)"/>
      <path d="M34 176 L54 68 Q95 50 136 68 L156 176 Z" fill="url(#sgInqRobe)" stroke="#eab308" stroke-width="4"/>
      <polygon points="95,12 122,48 112,72 78,72 68,48" fill="#fef3c7" stroke="#eab308" stroke-width="3.2"/>
      <rect x="76" y="46" width="38" height="12" rx="4" fill="#090d16"/>
      <circle cx="86" cy="52" r="3.5" fill="#fde047"/><circle cx="104" cy="52" r="3.5" fill="#fde047"/>
      <!-- 律法黃金天平 -->
      <line x1="28" y1="104" x2="162" y2="104" stroke="#fde047" stroke-width="4" stroke-linecap="round"/>
      <path d="M36 104 L24 134 H48 Z M154 104 L142 134 H166 Z" fill="rgba(250,204,21,0.32)" stroke="#fde047" stroke-width="2.5"/>
    </svg>`;
  }
  if (art === 'hc_boss_automaton') {
    return `<svg width="190" height="196" viewBox="0 0 194 198">
      <defs>
        <linearGradient id="sgAutoBrass" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f59e0b"/><stop offset="50%" stop-color="#92400e"/><stop offset="100%" stop-color="#291506"/></linearGradient>
        <radialGradient id="sgAutoCore" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#67e8f9"/><stop offset="60%" stop-color="#0284c7"/><stop offset="100%" stop-color="#082f49" stop-opacity="0"/></radialGradient>
      </defs>
      <ellipse cx="97" cy="184" rx="76" ry="12" fill="rgba(0,0,0,0.75)"/>
      <!-- 巨型發條齒輪雙翼 -->
      <circle cx="42" cy="84" r="34" fill="none" stroke="#d97706" stroke-width="6" stroke-dasharray="10 7"/>
      <circle cx="152" cy="84" r="34" fill="none" stroke="#d97706" stroke-width="6" stroke-dasharray="10 7"/>
      <polygon points="97,18 148,54 156,142 97,176 38,142 46,54" fill="url(#sgAutoBrass)" stroke="#fef08a" stroke-width="4"/>
      <circle cx="97" cy="96" r="34" fill="url(#sgAutoCore)"/>
      <circle cx="97" cy="96" r="22" fill="#090d16" stroke="#38bdf8" stroke-width="3.5"/>
      <path d="M97 78 V96 L112 104" stroke="#67e8f9" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <polygon points="62,48 80,62 62,68" fill="#ef4444"/><polygon points="132,48 114,62 132,68" fill="#ef4444"/>
    </svg>`;
  }
  if (art === 'hc_boss_twin_sun') {
    return `<svg width="166" height="178" viewBox="0 0 170 182">
      <defs><radialGradient id="sgSun" cx="50%" cy="38%" r="52%"><stop offset="0%" stop-color="#fef08a" stop-opacity="0.72"/><stop offset="100%" stop-color="#b45309" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="85" cy="170" rx="58" ry="10" fill="rgba(0,0,0,0.72)"/>
      <circle cx="85" cy="64" r="64" fill="url(#sgSun)"/>
      <circle cx="85" cy="58" r="38" fill="none" stroke="#fde047" stroke-width="3" stroke-dasharray="8 6"/>
      <path d="M40 162 L54 68 H116 L130 162 Z" fill="#b45309" stroke="#fef08a" stroke-width="3.5"/>
      <polygon points="85,18 106,50 85,78 64,50" fill="#fef3c7" stroke="#f59e0b" stroke-width="3"/>
      <circle cx="77" cy="48" r="3.5" fill="#dc2626"/><circle cx="93" cy="48" r="3.5" fill="#dc2626"/>
      <path d="M120 30 L146 20 L132 142 L116 142 Z" fill="#fef08a" stroke="#d97706" stroke-width="3"/>
    </svg>`;
  }
  if (art === 'hc_boss_twin_moon') {
    return `<svg width="166" height="178" viewBox="0 0 170 182">
      <defs><radialGradient id="sgMoon" cx="50%" cy="38%" r="52%"><stop offset="0%" stop-color="#c084fc" stop-opacity="0.68"/><stop offset="100%" stop-color="#1e1b4b" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="85" cy="170" rx="58" ry="10" fill="rgba(0,0,0,0.72)"/>
      <circle cx="85" cy="64" r="64" fill="url(#sgMoon)"/>
      <path d="M114 26 A36 36 0 1 0 114 96 A28 28 0 1 1 114 26 Z" fill="#e9d5ff" stroke="#a855f7" stroke-width="2.5"/>
      <path d="M40 162 L54 68 H116 L130 162 Z" fill="#312e81" stroke="#c084fc" stroke-width="3.5"/>
      <ellipse cx="85" cy="54" rx="20" ry="24" fill="#1e1b4b" stroke="#e9d5ff" stroke-width="3"/>
      <circle cx="77" cy="52" r="3.5" fill="#38bdf8"/><circle cx="93" cy="52" r="3.5" fill="#38bdf8"/>
      <circle cx="34" cy="88" r="14" fill="#6366f1" stroke="#e9d5ff" stroke-width="2.6"/>
    </svg>`;
  }
  if (art === 'black_poodle') {
    return `<svg width="135" height="122" viewBox="0 0 135 122" aria-hidden="true">
      <ellipse cx="69" cy="109" rx="55" ry="8" fill="#100d18" opacity=".75"/>
      <path d="M38 71Q24 63 23 46" fill="none" stroke="#373348" stroke-width="8" stroke-linecap="round"/>
      <circle cx="22" cy="44" r="10" fill="#201a29" stroke="#6e6178" stroke-width="2"/>
      <path d="M43 76L45 102h9l7-21h18l2 21h9l5-26-7-22-49 2Z" fill="#221d2b" stroke="#746684" stroke-width="2.5"/>
      <path d="M41 83c-9-3-13-10-10-17-4-8 3-17 11-17 4-8 16-9 22-3 7-4 16 1 17 9 5 5 3 15-3 18-4 9-13 11-20 8-4 4-12 5-17 2Z" fill="#2a2334" stroke="#71637f" stroke-width="2.5"/>
      <path d="M79 27c-4 6-6 21-6 32-1 10 11 15 17 8l4-18" fill="#211b2a" stroke="#8d779b" stroke-width="2.4"/>
      <path d="M86 50c-11-4-14-14-8-21-1-6 5-12 11-11 4-6 14-6 17 0 9-1 14 5 13 11 6 4 6 12 0 17l-6 13-22-3Z" fill="#2c2536" stroke="#8d779b" stroke-width="2.4"/>
      <path d="M111 43q9 2 17 8-3 8-16 9l-13-5 4-11Z" fill="#3d3349" stroke="#8d779b" stroke-width="2"/>
      <path d="M85 32q-3 10 1 23m3-33q5-5 8 1m5-1q5-5 9 0M37 64q7-8 13-2m1-11q5-5 9 0" fill="none" stroke="#5e4c6a" stroke-width="2" stroke-linecap="round"/>
      <circle cx="108" cy="39" r="3.3" fill="#f6d498"/><circle cx="109" cy="38" r="1" fill="#fff4dd"/>
      <ellipse cx="125" cy="51" rx="4.4" ry="3.1" fill="#120e16" stroke="#b4a2c0" stroke-width="1"/>
      <path d="M84 66q9 6 17 0" fill="none" stroke="#bb68a1" stroke-width="4"/><circle cx="98" cy="73" r="3" fill="#f4c479"/>
      <path d="M41 101q5-7 13-3 7 3 5 9H42q-4-2-1-6Zm37 0q6-7 13-3 7 3 5 9H79q-4-2-1-6Z" fill="#2c2536" stroke="#746684" stroke-width="2"/>
    </svg>`;
  }
  if (art === 'boss_final' || art === 'boss_final_awakened') {
    return `<svg width="256" height="268" viewBox="0 0 240 256">
      <defs>
        <radialGradient id="sgFinAura" cx="50%" cy="48%" r="52%"><stop offset="0%" stop-color="#e11d48" stop-opacity="0.56"/><stop offset="56%" stop-color="#6b1029" stop-opacity="0.28"/><stop offset="100%" stop-color="#000" stop-opacity="0"/></radialGradient>
      </defs>
      <ellipse cx="120" cy="242" rx="96" ry="13" fill="rgba(0,0,0,0.78)"/>
      <circle cx="120" cy="122" r="112" fill="url(#sgFinAura)"/>
      <circle cx="120" cy="122" r="98" fill="none" stroke="rgba(216,181,102,0.34)" stroke-width="2" stroke-dasharray="10 7"/>
      <circle cx="120" cy="122" r="82" fill="none" stroke="rgba(244,63,94,0.32)" stroke-width="1.6"/>
      ${includeLeePortrait ? `<image href="${art === 'boss_final_awakened' ? LEE_AWAKENED_PORTRAIT : LEE_ORIGINAL_PORTRAIT}" x="6" y="4" width="228" height="244" preserveAspectRatio="xMidYMax meet"/>` : ''}
    </svg>`;
  }
  if (art === 'lee_left') {
    return `<svg width="142" height="151" viewBox="0 0 148 156" aria-hidden="true">
      <ellipse cx="74" cy="142" rx="53" ry="9" fill="#08030f" opacity=".8"/>
      <path d="M20 56 L32 27 L59 17 L78 39 L93 18 L119 31 L130 65 L115 121 L78 139 L38 115 Z"
        fill="#241339" stroke="#a78bfa" stroke-width="3"/>
      <path d="M34 60 L74 40 L117 61 L99 110 L75 126 L48 110 Z" fill="#3b2567" stroke="#d8b4fe" stroke-width="3"/>
      <path d="M51 69 L74 54 L99 70 L84 107 L66 107 Z" fill="#110c25" stroke="#a78bfa" stroke-width="2"/>
      <path d="M55 76 H68 L74 70 L81 76 H94 M74 93 V121" fill="none" stroke="#c4b5fd" stroke-width="3"/>
      <path d="M19 69 H10 M26 91 H14 M123 72 H138" stroke="#c4b5fd" stroke-width="2" opacity=".55"/>
    </svg>`;
  }
  if (art === 'lee_right') {
    return `<svg width="146" height="157" viewBox="0 0 150 160" aria-hidden="true">
      <ellipse cx="76" cy="147" rx="54" ry="9" fill="#08030f" opacity=".8"/>
      <path d="M18 42 L56 60 L38 12 L75 37 L81 7 L100 43 L122 15 L123 60 L140 48 L125 112 L91 140 L49 118 Z"
        fill="#41132a" stroke="#fb7185" stroke-width="3" stroke-linejoin="round"/>
      <path d="M45 73 L84 51 L115 70 L101 116 L81 131 L58 111 Z" fill="#240d28" stroke="#fda4af" stroke-width="3"/>
      <path d="M63 81 L86 68 L100 81 L84 112 L72 99 Z" fill="#f43f5e" opacity=".85"/>
      <path d="M58 72 L72 82 M93 85 L110 71 M18 73 L41 89 M119 35 L133 25" stroke="#fecdd3" stroke-width="2.7" stroke-linecap="round"/>
    </svg>`;
  }
  // eye (密文窺探者 / 逆向分析者)
  return `<svg width="116" height="116" viewBox="0 0 116 116">
    <defs><radialGradient id="sgEye" cx="42%" cy="38%" r="60%"><stop offset="0%" stop-color="#475569"/><stop offset="65%" stop-color="#1e293b"/><stop offset="100%" stop-color="#090d16"/></radialGradient></defs>
    <ellipse cx="58" cy="104" rx="38" ry="8" fill="rgba(0,0,0,0.6)"/>
    <circle cx="58" cy="54" r="36" fill="url(#sgEye)" stroke="#38bdf8" stroke-width="3"/>
    <path d="M32 54 Q58 28 84 54 Q58 80 32 54 Z" fill="#f8fafc" stroke="#0f172a" stroke-width="2.5"/>
    <circle cx="58" cy="54" r="11" fill="#0284c7"/><circle cx="58" cy="54" r="5" fill="#090d16"/><circle cx="55" cy="51" r="2" fill="#fff"/>
  </svg>`;
}

// ==================== 角色與卡牌插畫 ====================
const NEW_CARD_ART = {
  des_c_probe: ['aim', 'needle', 'eye', 1],
  des_c_backhand: ['duel', 'hook', 'blade', 0],
  des_c_recover: ['crest', 'blade', 'rail', 2],
  des_c_offhand: ['vault', 'gauntlet', 'shell', 1],
  des_c_split: ['diagram', 'fork', 'arrow', 0],
  des_c_hook: ['shatter', 'hook', 'lock', 2],
  des_c_foresight: ['seal', 'eye', 'clock', 3],
  des_c_sentry: ['crest', 'lantern', 'gate', 1],
  des_u_pivot: ['sweep', 'gauntlet', 'arrow', 0],
  des_u_bitstorm: ['shatter', 'bolt', 'lattice', 1],
  des_u_overhand: ['crest', 'blade', 'split', 3],
  des_u_half_guard: ['vault', 'split', 'needle', 2],
  des_u_patrol: ['diagram', 'lantern', 'seal', 0],
  des_u_crosscut: ['duel', 'fork', 'blade', 2],
  des_u_register: ['diagram', 'clock', 'fork', 3],
  des_u_flaring: ['forge', 'blade', 'flame', 0],
  des_r_opening: ['aim', 'blade', 'eye', 3],
  des_r_final_flip: ['sweep', 'fork', 'bolt', 1],
  des_r_parity_guard: ['seal', 'split', 'seal', 2],
  des_r_split_chain: ['cascade', 'needle', 'fork', 0],
  tdes_c_lockplate: ['vault', 'shell', 'lock', 0],
  tdes_c_keyring: ['seal', 'ring', 'key', 1],
  tdes_c_returning: ['sweep', 'blade', 'flame', 1],
  tdes_c_layer_cut: ['shatter', 'chisel', 'shell', 2],
  tdes_c_baffle: ['crest', 'gate', 'shell', 0],
  tdes_c_ash_cover: ['forge', 'shell', 'ember', 3],
  tdes_c_furnace: ['sweep', 'hammer', 'flame', 3],
  tdes_c_fault_sort: ['diagram', 'sieve', 'split', 1],
  tdes_u_key_refund: ['cascade', 'key', 'arrow', 2],
  tdes_u_emergency: ['vault', 'lantern', 'lock', 2],
  tdes_u_chain_guard: ['seal', 'chain', 'shell', 0],
  tdes_u_forge_debris: ['shatter', 'ember', 'hammer', 3],
  tdes_u_crucible: ['forge', 'hammer', 'ring', 0],
  tdes_u_burnout: ['aim', 'ember', 'shield', 1],
  tdes_u_counterseal: ['duel', 'seal', 'hammer', 2],
  tdes_u_heat_sink: ['diagram', 'sieve', 'flame', 3],
  tdes_r_gatekeeper: ['crest', 'gate', 'key', 1],
  tdes_r_blackslag: ['cascade', 'hammer', 'ember', 0],
  tdes_r_restart: ['diagram', 'key', 'clock', 1],
  tdes_r_cindershell: ['forge', 'shield', 'shell', 2],
  aes_c_lookup: ['diagram', 'lattice', 'eye', 0],
  aes_c_row_shift: ['cascade', 'rail', 'arrow', 2],
  aes_c_parity: ['seal', 'split', 'lattice', 1],
  aes_c_xor_guard: ['vault', 'lattice', 'shield', 3],
  aes_c_seedbyte: ['crest', 'gem', 'spark', 3],
  aes_c_diagonal: ['duel', 'bolt', 'lattice', 0],
  aes_c_guardrow: ['crest', 'rail', 'shield', 0],
  aes_c_queue: ['cascade', 'clock', 'gem', 1],
  aes_u_double_lookup: ['diagram', 'eye', 'fork', 3],
  aes_u_key_shift: ['sweep', 'key', 'rail', 0],
  aes_u_crystal_key: ['seal', 'key', 'gem', 2],
  aes_u_trace: ['aim', 'eye', 'rail', 2],
  aes_u_key_burst: ['shatter', 'key', 'bolt', 3],
  aes_u_matrix_probe: ['aim', 'needle', 'lattice', 1],
  aes_u_cache_rows: ['vault', 'rail', 'clock', 0],
  aes_u_quiet_lattice: ['vault', 'lattice', 'gem', 2],
  aes_r_two_phase: ['duel', 'gem', 'split', 1],
  aes_r_inverse: ['seal', 'shield', 'arrow', 0],
  aes_r_key_forge: ['forge', 'key', 'spark', 2],
  aes_r_galois: ['cascade', 'bolt', 'spark', 3]
};

const CARD_ART_MOTIFS = {
  needle: 'M-18 8 L14 -11 L8 2 L-15 12 Z M8 -1 L16 9',
  blade: 'M-11 13 L9 -16 L18 -13 L16 -4 L-6 17 Z M-13 6 L2 18 M-17 20 L-11 12',
  hook: 'M-15 15 L0 -3 Q16 -16 20 -3 Q19 7 10 5 L14 0 M-14 8 L-7 17',
  eye: 'M-20 0 Q0 -18 20 0 Q0 18 -20 0 Z M0 -6 A6 6 0 1 1 0 6 A6 6 0 1 1 0 -6',
  gauntlet: 'M-15 11 L-16 -5 L-9 -5 L-9 -12 L-3 -12 L-3 -8 L4 -8 L4 -11 L11 -11 L16 -5 L13 11 L3 16 Z M-12 4 L12 2',
  shell: 'M-15 -9 Q0 -20 15 -9 L19 4 L12 15 H-12 L-19 4 Z M-10 -8 L-7 10 M0 -12 V12 M10 -8 L7 10',
  rail: 'M-18 -13 H9 L17 -6 H-18 Z M-12 -3 H18 V4 H-12 Z M-18 8 H10 L4 15 H-18 Z',
  arrow: 'M-19 -6 H1 V-14 L17 0 L1 14 V6 H-19 M-14 -1 H-8',
  fork: 'M-17 0 H-3 L7 -11 H17 M-3 0 L7 11 H17 M11 -15 L17 -11 L11 -7 M11 7 L17 11 L11 15',
  lock: 'M-12 -2 H12 V15 H-12 Z M-7 -2 V-8 Q0 -17 7 -8 V-2 M0 4 V9',
  clock: 'M0 -15 A15 15 0 1 1 0 15 A15 15 0 1 1 0 -15 M0 -10 V0 L8 4',
  lantern: 'M0 -18 L5 -12 L1 -7 L-5 -12 Z M-10 -7 H10 L15 13 H-15 Z M-6 11 L-3 -4 H3 L6 11',
  gate: 'M-20 15 H20 M-17 15 V-2 L-8 -15 H8 L17 -2 V15 M-9 14 V0 L0 -7 L9 0 V14',
  bolt: 'M3 -18 L-17 3 H-4 L-8 18 L18 -7 H5 Z',
  lattice: 'M-16 -13 H16 V13 H-16 Z M-5 -13 V13 M5 -13 V13 M-16 -4 H16 M-16 4 H16',
  split: 'M-18 -12 H-3 V12 H-18 Z M3 -12 H18 V12 H3 Z M-14 -5 H-7 M7 6 H14',
  seal: 'M0 -17 L14 -8 V8 L0 17 L-14 8 V-8 Z M0 -8 L8 0 L0 8 L-8 0 Z',
  flame: 'M-12 14 Q-20 4 -8 -5 Q-8 3 -4 2 Q6 -7 3 -18 Q23 -5 13 12 Q5 20 -12 14 Z',
  ring: 'M0 -16 A16 16 0 1 1 0 16 A16 16 0 1 1 0 -16 M0 -9 A9 9 0 1 0 0 9 A9 9 0 1 0 0 -9',
  key: 'M-13 -11 L-7 -15 L1 -11 L5 -4 L0 3 L-9 4 L-15 -3 Z M2 -1 L17 12 L13 16 L9 12 L6 14 L-2 7',
  chisel: 'M-15 15 L-18 9 L10 -16 L18 -7 L-10 17 Z M4 -10 L12 -2',
  ember: 'M-14 9 L-9 -5 L-2 -3 L2 -14 L14 2 L9 14 Z M-5 5 L6 7 L2 0',
  hammer: 'M-16 -11 H10 L18 -4 L10 4 H-16 Z M-3 4 V17 H4 V4 M-10 -7 H8',
  sieve: 'M-19 -11 H19 L8 5 V15 H-8 V5 Z M-12 -6 H12 M-7 -1 H7',
  chain: 'M-18 2 L-5 -10 Q2 -15 8 -8 L10 -5 M-10 5 L-8 8 Q-2 15 5 10 L18 -2 M-6 6 L6 -6',
  shield: 'M0 -18 L16 -12 L14 7 L0 18 L-14 7 L-16 -12 Z M-6 -2 H6 M0 -8 V4',
  gem: 'M0 -18 L18 -1 L0 18 L-18 -1 Z M0 -18 L7 -1 L0 18 L-7 -1 Z M-18 -1 H18',
  spark: 'M0 -17 L3 -5 L16 0 L3 4 L0 17 L-3 4 L-16 0 L-3 -5 Z'
};

function drawNewCardArt(art) {
  const plan = NEW_CARD_ART[art];
  if (!plan) return null;
  const [layout, primary, secondary, variant] = plan;
  const palette = art.startsWith('des_')
    ? [['#321a24','#f88b56','#ffdeb0'],['#351d32','#e15a71','#ffc793'],['#293134','#e8a551','#ffe5c6'],['#371727','#d77e9b','#fbd7ad']]
    : art.startsWith('tdes_')
      ? [['#2b1744','#a784ef','#ead9ff'],['#251b45','#818cf8','#f1d9ff'],['#211939','#d392f5','#f3e5ff'],['#39183a','#f18eaf','#ffd6e6']]
      : [['#122846','#4b9cea','#c9f3ff'],['#162544','#7f90f3','#d7ddff'],['#143d43','#5adcca','#c4fff2'],['#192747','#94a3ff','#e0fbff']];
  const [shadow, accent, light] = palette[variant];
  const piece = (name, x, y, scale = 1, rotation = 0, highlight = false) =>
    `<path d="${CARD_ART_MOTIFS[name]}" transform="translate(${x} ${y}) rotate(${rotation}) scale(${scale})" fill="${shadow}" fill-opacity=".82" stroke="${highlight ? light : accent}" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round"/>`;
  const wire = d => `<path d="${d}" fill="none" stroke="${accent}" stroke-width="1.3" opacity=".7"/>`;
  const ring = (x, y, radius) => `<circle cx="${x}" cy="${y}" r="${radius}" fill="none" stroke="${accent}" opacity=".58"/>`;
  const scenes = {
    aim: () => ring(69,39,31)+ring(69,39,22)+wire('M11 39 H119 M69 4 V72 M17 25 H48 M89 52 H116')+piece(secondary,97,22,.72,0)+piece(primary,55,42,1.28,-22,true),
    duel: () => wire('M8 63 L122 12 M4 55 L96 11 M34 73 L127 23')+piece(secondary,90,26,1.08,172)+piece(primary,46,43,1.4,-16,true),
    crest: () => `<path d="M15 57 L18 22 L65 7 L111 23 L115 57 L65 69 Z" fill="${shadow}" stroke="${accent}"/>`+wire('M26 51 L30 25 L65 16 L101 25 L105 51')+piece(secondary,96,49,.66,-18)+piece(primary,63,35,1.44,0,true),
    vault: () => `<path d="M19 63 V20 Q65 -3 111 20 V63 Z" fill="${shadow}" stroke="${accent}" stroke-width="2"/>`+wire('M29 62 V25 Q65 7 101 25 V62 M12 62 H118')+piece(secondary,95,53,.59,0)+piece(primary,59,37,1.25,0,true),
    diagram: () => wire('M12 20 H38 L57 36 H81 L108 11 M8 55 H35 L50 42 H78 L98 62 H120 M65 16 V59')+ring(11,20,3)+ring(116,62,4)+piece(secondary,101,39,.74,0)+piece(primary,58,39,1.12,0,true),
    shatter: () => `<path d="M12 31 L36 16 L32 33 Z M102 20 L119 31 L103 34 Z M95 56 L112 64 L90 70 Z M18 51 L29 59 L8 64 Z" fill="${accent}" opacity=".69"/>`+wire('M17 15 L51 30 M81 12 L74 25 M38 67 L55 54 M90 51 L121 49')+piece(secondary,85,42,1.07,17)+piece(primary,48,36,1.37,-21,true),
    seal: () => ring(65,38,33)+ring(65,38,28)+wire('M3 38 H127 M65 1 V75 M20 14 L39 28 M112 61 L92 48')+piece(secondary,98,40,.56,0)+piece(primary,64,38,1.37,0,true),
    sweep: () => wire('M8 57 Q20 5 100 11 Q129 16 121 42 M14 69 Q52 35 124 52 M9 43 Q13 15 78 5')+piece(secondary,102,28,.77,29)+piece(primary,54,43,1.47,-33,true),
    forge: () => `<path d="M16 69 L37 35 H94 L116 69 Z" fill="${shadow}" stroke="${accent}"/>`+wire('M15 56 H112 M31 66 L43 45 M94 66 L84 45 M18 23 L29 31 M108 24 L101 31')+piece(secondary,89,39,.91,15)+piece(primary,51,32,1.39,-17,true),
    cascade: () => wire('M8 66 L48 21 H90 L124 10 M21 70 L55 30 H99 L119 22')+piece(secondary,24,51,.63,-15)+piece(primary,61,40,1.08,-12,true)+piece(secondary,98,22,.77,12)
  };
  return `<svg viewBox="0 0 130 76" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="${art}-ink" x2=".93" y2="1"><stop stop-color="${shadow}"/><stop offset="1" stop-color="#070e1b"/></linearGradient>
    <radialGradient id="${art}-light"><stop stop-color="${accent}" stop-opacity=".49"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient></defs>
    <rect width="130" height="76" fill="url(#${art}-ink)"/><ellipse cx="${52+variant*10}" cy="39" rx="66" ry="41" fill="url(#${art}-light)"/>
    <path d="M3 16 V4 H24 M106 4 H127 V16 M3 60 V72 H24 M106 72 H127 V60" stroke="${accent}" fill="none" opacity=".53"/>
    <g>${scenes[layout]()}</g>
  </svg>`;
}

let _cardArtBaseMap = null;
const _cardArtSvgCache = new Map();
function getCardArtSVG(art) {
  if (_cardArtSvgCache.has(art)) return _cardArtSvgCache.get(art);
  const uniqueArt = drawNewCardArt(art);
  if (uniqueArt) {
    _cardArtSvgCache.set(art, uniqueArt);
    return uniqueArt;
  }
  if (_cardArtBaseMap) {
    const res = _cardArtBaseMap[art] || '';
    _cardArtSvgCache.set(art, res);
    return res;
  }
  // 角色特徵小元件：DES 黃金狼面戰盔、3DES 紫甲光縫盔與菱晶巨盾、AES 蒼藍菱面法冠與 4x4 矩陣
  const desHelm = (x, y, s = 1, flip = 1) => `<g transform="translate(${x},${y}) scale(${s * flip},${s})">
    <path d="M-16,-16 L-2,-6 L18,-20 L20,8 L2,20 L-16,10 Z" fill="#d97706" stroke="#2b1203" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M-12,-10 L-4,-11 M6,-10 L14,-14" stroke="#fef3c7" stroke-width="1.6" opacity="0.75"/>
    <path d="M-11,1 L-1,4 L-4,7 Z M4,4 L16,-1 L14,5 Z" fill="#fef08a"/>
  </g>`;
  const tdesHelm = (x, y, s = 1) => `<g transform="translate(${x},${y}) scale(${s})">
    <path d="M-16,-8 L0,-20 L16,-8 L14,16 L-14,16 Z" fill="#5b21b6" stroke="#140726" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M0,-20 V16" stroke="#d8b4fe" stroke-width="1.3" opacity="0.55"/>
    <rect x="-11" y="-1" width="22" height="5.5" rx="2.2" fill="#140726"/>
    <rect x="-9" y="0.5" width="18" height="2.6" rx="1.2" fill="#f0abfc"/>
  </g>`;
  const tdesShield = (x, y, s = 1) => `<g transform="translate(${x},${y}) scale(${s})">
    <path d="M-16,-20 L16,-14 L13,14 L0,24 L-13,14 Z" fill="#4c1d95" stroke="#e9d5ff" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="0" cy="1" r="8" fill="none" stroke="#f0abfc" stroke-width="1.8"/>
    <polygon points="0,-5 5,1 0,7 -5,1" fill="#fae8ff"/>
  </g>`;
  const aesMask = (x, y, s = 1) => `<g transform="translate(${x},${y}) scale(${s})">
    <polygon points="0,-20 18,0 0,20 -18,0" fill="#0b1524" stroke="#38bdf8" stroke-width="2.4"/>
    <polygon points="0,-12 10,0 0,12 -10,0" fill="#0284c7" stroke="#bae6fd" stroke-width="1.3"/>
    <circle cx="0" cy="0" r="4.5" fill="#e0f2fe"/>
  </g>`;
  const wrap = (id, c1, c2, glow, gx, gy, body) => `<svg viewBox="0 0 130 76" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="bg_${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient>
      <radialGradient id="gl_${id}" cx="${gx}%" cy="${gy}%" r="58%"><stop offset="0%" stop-color="${glow}" stop-opacity="0.52"/><stop offset="100%" stop-color="${c2}" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="130" height="76" fill="url(#bg_${id})"/>
    <rect width="130" height="76" fill="url(#gl_${id})"/>
    ${body}
  </svg>`;

  const m = {
    // ==================== DES 衛士（30 張獨立插畫：黃金狼面盔・紅披風・紅寶石巨劍） ====================
    des_strike: wrap('des_strike','#2c0d0d','#110608','#f97316',62,40,`
      <rect x="64" y="12" width="46" height="46" rx="4" fill="none" stroke="#b45309" stroke-width="1.6" opacity="0.55"/>
      <path d="M79 12V58 M95 12V58 M64 27H110 M64 43H110" stroke="#92400e" stroke-width="1.2" opacity="0.5"/>
      <path d="M10 68 C16 42 28 36 38 48 L32 76 H6 Z" fill="#991b1b" stroke="#2b0606" stroke-width="1.8"/>
      ${desHelm(32,32,0.85)}
      <path d="M40 62 Q76 14 122 10 Q88 32 54 68 Z" fill="#fb923c" stroke="#fef3c7" stroke-width="2"/>
      <path d="M48 58 Q80 22 114 16" stroke="#fff" stroke-width="1.8" fill="none"/>
    `),
    des_defend: wrap('des_defend','#0c1e33','#070f1a','#38bdf8',55,44,`
      <path d="M16 14 L52 62 M52 14 L16 62 M78 14 L114 62 M114 14 L78 62" stroke="#0284c7" stroke-width="1.6" opacity="0.35"/>
      ${desHelm(34,34,0.82)}
      <path d="M56 12 L84 6 L112 12 V38 C112 54 98 64 84 70 C70 64 56 54 56 38 Z" fill="#1e3a5f" stroke="#7dd3fc" stroke-width="2.4"/>
      <path d="M64 24 L104 46 M104 24 L64 46" stroke="#e0f2fe" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="84" cy="35" r="5" fill="#fbbf24" stroke="#fff" stroke-width="1.2"/>
    `),
    des_ebox: wrap('des_ebox','#35100c','#140608','#fbbf24',65,38,`
      <path d="M65 38 L14 10 M65 38 L116 10 M65 38 L12 40 M65 38 L118 40 M65 38 L22 68 M65 38 L108 68" stroke="#f97316" stroke-width="2.5" stroke-dasharray="5 3"/>
      <polygon points="65,10 88,24 88,52 65,66 42,52 42,24" fill="rgba(234,88,12,0.28)" stroke="#fde047" stroke-width="2.2"/>
      <path d="M22 60 L66 36 L74 42 L30 66 Z" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.4"/>
      <circle cx="65" cy="38" r="8" fill="#fef08a" stroke="#ef4444" stroke-width="2"/>
    `),
    des_swap: wrap('des_swap','#24122a','#0b1322','#fbbf24',50,38,`
      <rect x="0" y="0" width="65" height="76" fill="#d97706" opacity="0.16"/>
      <rect x="65" y="0" width="65" height="76" fill="#0284c7" opacity="0.18"/>
      <path d="M18 22 H94 L80 10" stroke="#fbbf24" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M112 54 H36 L50 66" stroke="#38bdf8" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="20" y="54" fill="#fde047" font-size="22" font-weight="900">L</text>
      <text x="94" y="34" fill="#7dd3fc" font-size="22" font-weight="900">R</text>
      ${desHelm(65,38,0.62)}
    `),
    des_c_jab: wrap('des_c_jab','#2b1109','#110705','#fde047',78,38,`
      <path d="M8 22 H72 M14 38 H98 M10 54 H78" stroke="#f97316" stroke-width="2.2" stroke-linecap="round" opacity="0.7"/>
      <path d="M16 46 C22 24 38 22 46 38 L34 62 Z" fill="#b91c1c"/>
      ${desHelm(32,28,0.72)}
      <polygon points="44,35 122,38 44,43" fill="#f8fafc" stroke="#fbbf24" stroke-width="1.8"/>
      <path d="M40 28 V48" stroke="#d97706" stroke-width="4.5" stroke-linecap="round"/>
      <circle cx="40" cy="38" r="3.5" fill="#ef4444"/>
    `),
    des_c_wall: wrap('des_c_wall','#1f252e','#0d1016','#94a3b8',50,40,`
      <path d="M8 76 V18 H28 V28 H48 V18 H82 V28 H102 V18 H122 V76 Z" fill="#475569" stroke="#cbd5e1" stroke-width="2"/>
      <path d="M8 44 H122 M8 60 H122 M38 28 V44 M92 28 V44 M65 44 V60" stroke="#0f172a" stroke-width="2.2"/>
      <circle cx="24" cy="36" r="2.2" fill="#e2e8f0"/><circle cx="106" cy="36" r="2.2" fill="#e2e8f0"/>
      <circle cx="24" cy="52" r="2.2" fill="#e2e8f0"/><circle cx="106" cy="52" r="2.2" fill="#e2e8f0"/>
      ${desHelm(65,24,0.65)}
    `),
    des_c_sweep: wrap('des_c_sweep','#33100a','#130607','#fb923c',65,45,`
      <path d="M6 56 C44 10 90 10 124 44 C88 26 48 34 12 68 Z" fill="#ea580c" stroke="#fef08a" stroke-width="2.2"/>
      <path d="M16 54 C50 22 86 22 116 42" stroke="#fff" stroke-width="2.2" fill="none"/>
      <path d="M24 76 L46 44 L76 48 L64 76 Z" fill="#991b1b"/>
      ${desHelm(60,34,0.75)}
      <circle cx="102" cy="24" r="3" fill="#fde047"/><circle cx="26" cy="26" r="2.2" fill="#fdba74"/>
    `),
    des_c_shift: wrap('des_c_shift','#261b0b','#100b06','#fde047',68,36,`
      <path d="M8 44 Q42 18 122 20 M12 58 Q56 36 118 40" stroke="#fbbf24" stroke-width="2.6" fill="none" opacity="0.65"/>
      ${desHelm(28,38,0.78)}
      <rect x="64" y="14" width="24" height="34" rx="3" fill="#7c2d12" stroke="#fde047" stroke-width="2" transform="rotate(-12 76 31)"/>
      <rect x="86" y="20" width="24" height="34" rx="3" fill="#b45309" stroke="#fef9c3" stroke-width="2" transform="rotate(10 98 37)"/>
      <path d="M52 24 L62 18 M50 38 L64 36" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
    `),
    des_c_feint: wrap('des_c_feint','#1c1428','#0c0a14','#38bdf8',65,38,`
      <g opacity="0.42">${desHelm(34,32,0.8)}</g>
      <path d="M18 54 L64 20" stroke="#f97316" stroke-width="3.5" stroke-dasharray="5 3" stroke-linecap="round"/>
      ${desHelm(82,34,0.85,-1)}
      <path d="M58 18 Q44 38 60 62" stroke="#38bdf8" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path d="M58 18 Q44 38 60 62" stroke="#e0f2fe" stroke-width="1.8" fill="none"/>
    `),
    des_c_pommel: wrap('des_c_pommel','#261409','#0f0805','#fbbf24',82,46,`
      <path d="M12 14 L82 48" stroke="#94a3b8" stroke-width="9" stroke-linecap="round"/>
      <path d="M12 14 L82 48" stroke="#e2e8f0" stroke-width="3" stroke-linecap="round"/>
      <path d="M52 22 L42 44" stroke="#b45309" stroke-width="6" stroke-linecap="round"/>
      <circle cx="84" cy="49" r="15" fill="#d97706" stroke="#fef08a" stroke-width="2.6"/>
      <circle cx="84" cy="49" r="7" fill="#dc2626" stroke="#fef3c7" stroke-width="1.4"/>
      <path d="M98 30 L114 20 M103 48 L120 48 M96 62 L110 72" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>
    `),
    des_c_brace: wrap('des_c_brace','#1c1914','#0b0d12','#d97706',65,42,`
      <ellipse cx="65" cy="64" rx="50" ry="8" fill="#d97706" opacity="0.38"/>
      <path d="M36 68 L44 34 L86 34 L94 68 Z" fill="#44403c" stroke="#1c1917" stroke-width="2"/>
      ${desHelm(65,24,0.78)}
      <path d="M16 48 L114 38" stroke="#e2e8f0" stroke-width="6.5" stroke-linecap="round"/>
      <path d="M16 48 L114 38" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/>
      <circle cx="48" cy="45" r="5" fill="#d97706" stroke="#fef08a" stroke-width="1.4"/>
    `),
    des_c_twin: wrap('des_c_twin','#2b0d15','#11060a','#fb923c',70,38,`
      ${desHelm(26,38,0.75)}
      <path d="M40 24 L118 16 L84 32 Z" fill="#f97316" stroke="#fef3c7" stroke-width="1.8"/>
      <path d="M40 50 L118 42 L84 58 Z" fill="#fbbf24" stroke="#fff" stroke-width="1.8"/>
      <path d="M52 25 L108 19 M52 51 L108 45" stroke="#fff" stroke-width="1.6"/>
    `),
    des_c_rush: wrap('des_c_rush','#381207','#140605','#f59e0b',62,38,`
      <path d="M4 16 H56 M6 32 H44 M4 56 H64" stroke="#fde047" stroke-width="2.5" stroke-linecap="round" opacity="0.7"/>
      <path d="M12 46 Q46 28 74 36 L44 62 Z" fill="#dc2626" stroke="#fb923c" stroke-width="1.8"/>
      ${desHelm(82,34,0.88)}
      <path d="M96 36 L124 28 L104 46 Z" fill="#fef08a"/>
    `),
    des_c_guardstep: wrap('des_c_guardstep','#102336','#160f0a','#38bdf8',55,52,`
      <ellipse cx="52" cy="60" rx="40" ry="10" fill="none" stroke="#38bdf8" stroke-width="2.6"/>
      <ellipse cx="52" cy="60" rx="24" ry="6" fill="none" stroke="#bae6fd" stroke-width="1.8"/>
      <path d="M36 22 H58 L62 56 H32 Z" fill="#44403c" stroke="#cbd5e1" stroke-width="2"/>
      <path d="M32 52 H68 L74 60 H30 Z" fill="#292524" stroke="#fbbf24" stroke-width="1.8"/>
      <path d="M78 52 L114 14 L120 20 L86 58 Z" fill="#fef08a" stroke="#f59e0b" stroke-width="2"/>
    `),
    des_u_pc1: wrap('des_u_pc1','#112233','#0a0f18','#fef08a',65,32,`
      <polygon points="44,0 86,0 102,76 28,76" fill="#fef08a" opacity="0.25"/>
      <path d="M44 16 L65 10 L86 16 V42 C86 54 75 63 65 68 C55 63 44 54 44 42 Z" fill="#0369a1" stroke="#fef9c3" stroke-width="2.4"/>
      <path d="M65 18 V58 M51 36 H79" stroke="#fef08a" stroke-width="3.5" stroke-linecap="round"/>
      <rect x="16" y="28" width="12" height="5" fill="#ef4444" opacity="0.6" transform="rotate(-20 22 30)"/>
      <rect x="102" y="42" width="12" height="5" fill="#ef4444" opacity="0.6" transform="rotate(24 108 44)"/>
    `),
    des_u_pc2: wrap('des_u_pc2','#29140a','#100806','#fbbf24',66,38,`
      <rect x="16" y="52" width="46" height="14" rx="3" fill="#57534e" stroke="#a8a29e" stroke-width="2" transform="rotate(-8 39 59)"/>
      <path d="M24 52 L112 14 L118 22 L34 62 Z" fill="#e2e8f0" stroke="#64748b" stroke-width="2"/>
      <path d="M56 38 L46 18 M64 36 L76 14 M70 40 L94 32 M50 42 L34 32" stroke="#fde047" stroke-width="2.8" stroke-linecap="round"/>
      <circle cx="62" cy="40" r="6" fill="#fb923c"/><circle cx="62" cy="40" r="3" fill="#fff"/>
    `),
    des_u_feistel: wrap('des_u_feistel','#24120c','#0a1929','#fbbf24',65,38,`
      <path d="M12 64 Q44 26 78 10 Q56 36 28 68 Z" fill="#f59e0b" stroke="#fef3c7" stroke-width="1.8"/>
      <path d="M118 64 Q86 26 52 10 Q74 36 102 68 Z" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.8"/>
      ${desHelm(32,36,0.72)}
      <g opacity="0.88">${desHelm(98,36,0.72,-1)}</g>
      <circle cx="65" cy="24" r="6" fill="#fef08a"/>
    `),
    des_u_parity: wrap('des_u_parity','#171d2e','#0b0e17','#fbbf24',65,38,`
      <polygon points="65,6 98,22 98,54 65,70 32,54 32,22" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" stroke-width="2.4"/>
      <circle cx="65" cy="38" r="24" fill="none" stroke="#fbbf24" stroke-width="2" stroke-dasharray="6 4"/>
      ${desHelm(65,38,0.82)}
    `),
    des_u_ambush: wrap('des_u_ambush','#2b0a0e','#120507','#ef4444',72,38,`
      <circle cx="78" cy="38" r="22" fill="none" stroke="#ef4444" stroke-width="2.8" stroke-dasharray="7 4"/>
      <path d="M78 10 V66 M50 38 H106" stroke="#f87171" stroke-width="1.8"/>
      <path d="M10 60 L82 36 L76 46 L16 68 Z" fill="#fef08a" stroke="#f97316" stroke-width="1.8"/>
      <circle cx="78" cy="38" r="6" fill="#fff" stroke="#ef4444" stroke-width="2"/>
    `),
    des_u_whirl: wrap('des_u_whirl','#2a0f12','#0f0914','#fb923c',65,38,`
      <ellipse cx="65" cy="22" rx="46" ry="9" fill="none" stroke="#fef3c7" stroke-width="3"/>
      <ellipse cx="65" cy="38" rx="38" ry="8" fill="none" stroke="#f97316" stroke-width="3.2"/>
      <ellipse cx="65" cy="54" rx="26" ry="6" fill="none" stroke="#ef4444" stroke-width="2.6"/>
      <path d="M18 22 L112 44 M110 18 L20 44" stroke="#fde047" stroke-width="2.2"/>
      ${desHelm(65,36,0.68)}
    `),
    des_u_flip_guard: wrap('des_u_flip_guard','#0d1f33','#170e10','#38bdf8',64,38,`
      <path d="M10 22 L48 34 M8 40 L46 42 M14 58 L50 50" stroke="#fca5a5" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M52 12 Q74 38 52 66" stroke="#38bdf8" stroke-width="6" fill="none" stroke-linecap="round"/>
      <path d="M52 12 Q74 38 52 66" stroke="#e0f2fe" stroke-width="2" fill="none"/>
      ${desHelm(90,38,0.85,-1)}
      <path d="M54 24 L82 54" stroke="#cbd5e1" stroke-width="4" stroke-linecap="round"/>
    `),
    des_u_bloodrush: wrap('des_u_bloodrush','#33060a','#140305','#ef4444',65,40,`
      <path d="M24 76 Q38 38 65 8 Q92 38 106 76 Z" fill="#991b1b" opacity="0.55"/>
      <path d="M65 10 C82 30 88 46 79 59 C72 67 58 67 51 59 C42 46 48 30 65 10 Z" fill="#dc2626" stroke="#fca5a5" stroke-width="2.2"/>
      <polygon points="68,24 56,42 66,42 61,58 76,38 66,38" fill="#fde047"/>
    `),
    des_u_stance_flow: wrap('des_u_stance_flow','#24160b','#0b1829','#fbbf24',65,38,`
      <path d="M24 38 A41 26 0 0 1 106 38" fill="none" stroke="#f59e0b" stroke-width="4.5" stroke-linecap="round"/>
      <polygon points="106,38 96,29 98,42" fill="#fde047"/>
      <path d="M106 38 A41 26 0 0 1 24 38" fill="none" stroke="#38bdf8" stroke-width="4.5" stroke-linecap="round"/>
      <polygon points="24,38 34,47 32,34" fill="#bae6fd"/>
      ${desHelm(65,38,0.78)}
    `),
    des_u_cripple: wrap('des_u_cripple','#29080f','#120509','#dc2626',65,38,`
      <ellipse cx="44" cy="48" rx="14" ry="8" fill="none" stroke="#94a3b8" stroke-width="4" transform="rotate(-25 44 48)"/>
      <ellipse cx="86" cy="28" rx="14" ry="8" fill="none" stroke="#94a3b8" stroke-width="4" transform="rotate(-25 86 28)"/>
      <path d="M22 14 L108 62" stroke="#ef4444" stroke-width="7" stroke-linecap="round"/>
      <path d="M22 14 L108 62" stroke="#fef08a" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="65" cy="38" r="6" fill="#fca5a5"/>
    `),
    des_r_sbox8: wrap('des_r_sbox8','#2e1107','#120605','#f59e0b',65,38,`
      <path d="M10 58 L54 8 M24 64 L68 10 M38 66 L82 12 M52 68 L96 14 M66 68 L110 16 M80 68 L122 20 M16 20 L114 58 M18 54 L112 18" stroke="#f59e0b" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M10 58 L54 8 M38 66 L82 12 M66 68 L110 16" stroke="#fef9c3" stroke-width="1.3" stroke-linecap="round"/>
      ${desHelm(65,38,0.72)}
    `),
    des_r_fp: wrap('des_r_fp','#350d0c','#140609','#fde047',65,34,`
      <circle cx="65" cy="38" r="32" fill="none" stroke="#f59e0b" stroke-width="2" stroke-dasharray="8 4"/>
      <circle cx="65" cy="38" r="22" fill="none" stroke="#fb923c" stroke-width="2.4"/>
      <path d="M60 4 L70 4 L74 52 L65 72 L56 52 Z" fill="#fef08a" stroke="#ef4444" stroke-width="2"/>
      <path d="M46 18 H84" stroke="#d97706" stroke-width="5" stroke-linecap="round"/>
      <circle cx="65" cy="18" r="4" fill="#dc2626"/>
    `),
    des_r_mirror: wrap('des_r_mirror','#331608','#082038','#fbbf24',65,38,`
      <rect x="0" y="0" width="65" height="76" fill="#ea580c" opacity="0.24"/>
      <rect x="65" y="0" width="65" height="76" fill="#0284c7" opacity="0.26"/>
      <path d="M12 20 L38 34 L16 54 M118 20 L92 34 L114 54" stroke="#fef08a" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M65 4 V72" stroke="#fff" stroke-width="2" stroke-dasharray="4 3" opacity="0.7"/>
      ${desHelm(65,38,1.02)}
    `),
    des_r_overdrive: wrap('des_r_overdrive','#331906','#120904','#fde047',65,38,`
      <g opacity="0.32">${desHelm(28,38,0.75)}</g>
      <g opacity="0.58">${desHelm(56,38,0.82)}</g>
      ${desHelm(88,38,0.9)}
      <path d="M10 18 L52 24 L42 36 L86 20 M16 62 L66 52 L58 64 L114 48" stroke="#fde047" stroke-width="3" fill="none" stroke-linecap="round"/>
    `),
    des_r_execute: wrap('des_r_execute','#2b050a','#0d0205','#ef4444',65,34,`
      <circle cx="65" cy="30" r="24" fill="#991b1b" stroke="#f87171" stroke-width="1.5" opacity="0.78"/>
      <path d="M57 2 H73 L76 52 L65 73 L54 52 Z" fill="#f8fafc" stroke="#dc2626" stroke-width="2.2"/>
      <path d="M65 10 V64" stroke="#ef4444" stroke-width="2.4"/>
      <path d="M40 50 Q65 70 90 50" stroke="#f43f5e" stroke-width="4" fill="none" stroke-linecap="round"/>
      <circle cx="52" cy="64" r="3" fill="#dc2626"/><circle cx="78" cy="60" r="2.5" fill="#dc2626"/>
    `),
    des_r_blade_form: wrap('des_r_blade_form','#3a1f05','#170b04','#fde047',65,38,`
      <circle cx="65" cy="38" r="31" fill="none" stroke="#fde047" stroke-width="2.6"/>
      <path d="M22 68 L98 8 L106 14 L30 72 Z M108 68 L32 8 L24 14 L100 72 Z" fill="#fef3c7" stroke="#d97706" stroke-width="1.8"/>
      <path d="M36 56 L46 66 M94 56 L84 66" stroke="#b45309" stroke-width="4.5" stroke-linecap="round"/>
      ${desHelm(65,38,0.95)}
    `),

    // ==================== 3DES 堡壘（30 張獨立插畫：紫甲粉紫光縫盔・菱晶巨盾・虛無幽火） ====================
    tdes_enc: wrap('tdes_enc','#2b1047','#11061f','#c084fc',70,38,`
      ${tdesHelm(30,38,0.85)}
      <path d="M44 58 Q82 14 120 12 Q88 36 58 66 Z" fill="#c084fc" stroke="#fae8ff" stroke-width="2"/>
      <text x="86" y="54" fill="#fde047" font-size="22" font-weight="900" stroke="#3b0764" stroke-width="1">E</text>
    `),
    tdes_dec: wrap('tdes_dec','#1f1042','#0d0821','#a855f7',65,38,`
      ${tdesHelm(32,36,0.78)}
      ${tdesShield(80,38,1.15)}
      <text x="104" y="28" fill="#7dd3fc" font-size="20" font-weight="900">D</text>
    `),
    tdes_ede: wrap('tdes_ede','#2c104a','#120721','#e879f9',65,38,`
      <ellipse cx="65" cy="38" rx="48" ry="22" fill="none" stroke="#d8b4fe" stroke-width="2.4" stroke-dasharray="8 4"/>
      <circle cx="24" cy="38" r="11" fill="#7e22ce" stroke="#fde047" stroke-width="2"/><text x="19" y="43" fill="#fef08a" font-size="14" font-weight="900">E</text>
      <circle cx="65" cy="18" r="11" fill="#1d4ed8" stroke="#bae6fd" stroke-width="2"/><text x="60" y="23" fill="#e0f2fe" font-size="14" font-weight="900">D</text>
      <circle cx="106" cy="38" r="11" fill="#7e22ce" stroke="#fde047" stroke-width="2"/><text x="101" y="43" fill="#fef08a" font-size="14" font-weight="900">E</text>
      ${tdesHelm(65,52,0.68)}
    `),
    tdes_k2: wrap('tdes_k2','#23113b','#0d071a','#fde047',65,38,`
      <circle cx="44" cy="28" r="11" fill="none" stroke="#fde047" stroke-width="4"/>
      <path d="M52 35 L92 60 M76 50 L70 59 M85 55 L79 64" stroke="#fde047" stroke-width="4" stroke-linecap="round"/>
      <circle cx="86" cy="28" r="11" fill="none" stroke="#e879f9" stroke-width="4"/>
      <path d="M78 35 L38 60 M54 50 L60 59 M45 55 L51 64" stroke="#e879f9" stroke-width="4" stroke-linecap="round"/>
      <circle cx="65" cy="42" r="5" fill="#fff"/>
    `),
    des_u_overload: `<div class="card-art-gif-wrap"><img src="assets/des_u_overload.gif" alt="超負荷" draggable="false"></div>`,
    des_u_end_process: wrap('des_u_end_process','#293350','#12111a','#f47563',66,38,`
      <rect x="28" y="22" width="84" height="53" rx="6" fill="#181a2e" stroke="#97cbda" stroke-width="3"/>
      <path d="M29 33h82M36 28h4m5 0h4" stroke="#97cbda" stroke-width="2"/>
      <path d="m44 47 9 7-9 7m15 0h10" fill="none" stroke="#80edbf" stroke-width="3"/>
      <circle cx="91" cy="54" r="13" fill="#552639" stroke="#fa6969" stroke-width="2"/>
      <path d="m85 48 12 12m0-12L85 60" stroke="#ffe1d6" stroke-width="3.5" stroke-linecap="round"/>`),
    tdes_u_exploit_weakness: wrap('tdes_u_exploit_weakness','#392750','#110f24','#d18dff',65,40,`
      <ellipse cx="68" cy="63" rx="42" ry="8" fill="#151026" stroke="#654e93" stroke-width="1.4"/>
      <path d="M28 37Q63 9 101 32Q68 23 39 48Z" fill="#8152bd" stroke="#c69dfa" stroke-width="2"/>
      <path d="M37 52Q74 30 112 39Q78 47 54 65Z" fill="#a96de9" stroke="#f2d8ff" stroke-width="2.2"/>
      <path d="m69 19 10 6-2 11-9 5-8-8 2-10Z" fill="#22314d" stroke="#c4b5fd" stroke-width="2"/>
      <path d="m65 39-8 8 10 11 9-6-6-10Z" fill="#23344c" stroke="#9aacf0" stroke-width="2"/>
      <path d="m74 58 8 7 15-3-10-10M75 42l12 2 10-7" fill="none" stroke="#c4b5fd" stroke-width="2" stroke-linecap="round"/>
      <path d="m88 24 4-9 3 8 9 3-8 4-3 8-4-8-8-3Z" fill="#ffe192"/>
      <path d="m110 51 6-4m-12 14 8-1M31 25l-8 5" stroke="#f0b7ff" stroke-width="2" stroke-linecap="round"/>
    `),
    tdes_u_press_opening: wrap('tdes_u_press_opening','#28234d','#100c23','#aa85ff',76,36,`
      <path d="M12 63 45 52m-30 2 18-7m-15 22 22-8" fill="none" stroke="#a285ed" stroke-width="2" stroke-linecap="round"/>
      <path d="M78 15 101 21 99 35 89 39 94 49 75 63 59 51 61 38 55 29 60 21Z" fill="#35254f" stroke="#d5bdff" stroke-width="2.5"/>
      <path d="m78 21 17 5-2 7-9 5 4 9-13 9-10-8 2-11-5-7 3-5Z" fill="none" stroke="#8159aa" stroke-width="2"/>
      <path d="m49 52 13-13 36-4 13 4-48 15-10 10Z" fill="#d9caff" stroke="#fff4d9" stroke-width="1.8"/>
      <path d="m43 56 10 9-6 5-10-10Z" fill="#d2a2f3" stroke="#f5d6ff" stroke-width="1.6"/>
      <path d="m101 33 8-10m0 12 12-2m-16 10 10 6" fill="none" stroke="#ffcf7d" stroke-width="2" stroke-linecap="round"/>
      <path d="m89 37 6-12m-7 23 8 8" fill="none" stroke="#ffeab5" stroke-width="1.8"/>
      <path d="m112 15 5 5-5 5-5-5Z" fill="#e9bbff"/>
    `),
    tdes_r_corrupt_strike: wrap('tdes_r_corrupt_strike','#302543','#110d1d','#cc82f6',78,36,`
      <g fill="#322448" stroke="#bc83d9" stroke-width="2"><rect x="25" y="40" width="19" height="27" rx="3" transform="rotate(-20 34 52)"/><rect x="43" y="24" width="19" height="27" rx="3" transform="rotate(12 52 37)"/><rect x="38" y="59" width="16" height="22" rx="3" transform="rotate(-14 46 70)"/></g>
      <path d="m61 62 13-18-8-3 32-15-8-5 33-5-9 31-7-8-26 33-2-11-16 13z" fill="#a858e1" stroke="#f6c8ff" stroke-width="2"/>
      <path d="M55 63q24-27 61-40M21 72l7 5m31-52 9-6m-7 52 5 9" fill="none" stroke="#fff1cc" stroke-width="2"/>`),
    tdes_c_otp_key: wrap('tdes_c_otp_key','#24213f','#0c0918','#d9aafa',65,38,`
      <circle cx="36" cy="39" r="16" fill="#633ca0" stroke="#ead2ff" stroke-width="3"/>
      <circle cx="35" cy="39" r="6" fill="#1d122c" stroke="#d6a9ff" stroke-width="2"/>
      <path d="M52 39 H92 L100 30 H109 L116 42 L106 52 H98 V47 H87 V43 H52Z" fill="#ba93d9" stroke="#ffe4fb" stroke-width="2"/>
      <path d="M13 21 L23 16 M11 55 L20 59 M91 17 L85 25 M102 65 L93 60" stroke="#c98cec" stroke-width="2" fill="none"/>
    `),
    tdes_c_cleave: wrap('tdes_c_cleave','#371b31','#120b1c','#ff908f',68,33,`
      <path d="M12 57 Q67 66 119 16 Q103 48 76 60 Q44 75 12 57Z" fill="#f0848f" stroke="#ffe1b9" stroke-width="2.3"/>
      <path d="M10 49 Q61 58 108 24 M27 39 Q54 47 86 32" fill="none" stroke="#a85586" stroke-width="2"/>
      <path d="M25 19 L35 14 L40 25 L29 28Z M56 16 L66 10 L69 19 L62 23Z M87 20 L92 9 L99 16 L96 25Z" fill="#793f62" stroke="#e7a3b7" stroke-width="1.6"/>
      <path d="M111 49 Q99 64 111 67 Q123 65 111 49Z" fill="#e4526c" stroke="#ffb5ac" stroke-width="2"/>
    `),
    tdes_c_sequence: wrap('tdes_c_sequence','#1d2545','#110d22','#c5a4ff',65,40,`
      <path d="M16 47 H39 L48 34 H71 L80 20 H106" fill="none" stroke="#deacff" stroke-width="3"/>
      <path d="M93 12 L113 20 L95 28" fill="none" stroke="#ffe1af" stroke-width="3"/>
      <rect x="15" y="40" width="18" height="20" rx="3" fill="#474171" stroke="#aaa4ff" stroke-width="2"/>
      <rect x="48" y="30" width="20" height="23" rx="3" fill="#644790" stroke="#e6adff" stroke-width="2"/>
      <path d="M28 50 L21 52 M56 46 L60 36 M57 7 V20 M10 29 H21 M85 45 L99 50 M91 59 L110 66" fill="none" stroke="#ffe8bf" stroke-width="2"/>
    `),
    tdes_c_firewall: wrap('tdes_c_firewall','#422030','#120d1c','#ffa87f',67,33,`
      <path d="M18 62 V32 H113 V62Z" fill="#654261" stroke="#dab0df" stroke-width="2"/>
      <path d="M18 42 H113 M18 53 H113 M41 33 V42 M69 33 V42 M91 33 V42 M30 42 V53 M61 42 V53 M84 42 V53 M101 42 V53 M43 53 V62 M70 53 V62 M95 53 V62" fill="none" stroke="#2c203f" stroke-width="2"/>
      <path d="M28 31 Q23 25 32 17 L35 24 Q40 19 42 11 Q53 21 49 31 M56 31 Q50 20 65 11 L68 20 L76 6 Q87 17 82 31 M91 31 Q86 23 100 14 Q98 22 104 22 Q107 21 107 16 Q114 24 105 32" fill="#e97d76" stroke="#ffdcaa" stroke-width="1.8"/>
      <path d="M12 66 H119" stroke="#e7a6b2" stroke-width="2"/>
    `),
    uni_u_draw_sword: wrap('uni_u_draw_sword','#243442','#101522','#d6f1f3',70,24,`
      <path d="M29 60 L60 31 L103 12 L89 35 L53 57 L36 59Z" fill="#7e6467" stroke="#d3a895" stroke-width="2"/>
      <path d="M42 54 L57 39 L102 10 L108 15 L78 45 L49 60Z" fill="#c4e6e8" stroke="#f1ffff" stroke-width="2.2"/>
      <path d="M43 51 L52 63 M29 64 L44 56" stroke="#e5a162" stroke-width="4" stroke-linecap="round"/>
      <path d="M84 10 L88 23 L102 26 L88 31 L85 42 L81 31 L69 27 L81 23Z" fill="#fff1ba"/>
    `),
    uni_u_clever_plan: wrap('uni_u_clever_plan','#193c42','#101825','#90e3c4',65,38,`
      <path d="M26 13 L103 19 L96 66 L19 59Z" fill="#8ca69b" stroke="#daebcb" stroke-width="2"/>
      <path d="M33 23 L46 28 L35 39 L46 47 L64 44 L78 49 L88 35" fill="none" stroke="#233a44" stroke-width="2.4" stroke-dasharray="4 3"/>
      <circle cx="33" cy="23" r="3.5" fill="#476f6d"/><circle cx="46" cy="47" r="3.5" fill="#6d5c83"/>
      <path d="M80 29 L92 42 M93 30 L80 42" stroke="#a34f66" stroke-width="2.7"/>
      <path d="M107 56 L117 35 L121 36 L116 61 L109 66Z" fill="#f9d9a8" stroke="#69607b" stroke-width="2"/>
    `),
    tdes_c_bash: wrap('tdes_c_bash','#28123b','#12081c','#a855f7',70,40,`
      <path d="M18 68 L30 28 L66 28 L76 68 Z" fill="#4c1d95" stroke="#c4b5fd" stroke-width="2"/>
      ${tdesHelm(46,24,0.82)}
      ${tdesShield(82,42,1.0)}
      <path d="M100 22 L120 14 M104 40 L124 40 M100 58 L118 66" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>
    `),
    tdes_c_guard: wrap('tdes_c_guard','#1f0d38','#0b0518','#f0abfc',65,38,`
      <path d="M28 12 L48 6 L68 12 V42 C68 54 58 62 48 66 C38 62 28 54 28 42 Z" fill="rgba(168,85,247,0.35)" stroke="#d8b4fe" stroke-width="2.2" stroke-dasharray="5 3"/>
      <path d="M62 12 L82 6 L102 12 V42 C102 54 92 62 82 66 C72 62 62 54 62 42 Z" fill="rgba(232,121,249,0.35)" stroke="#fae8ff" stroke-width="2.2" stroke-dasharray="5 3"/>
      <circle cx="65" cy="36" r="6" fill="#fae8ff" opacity="0.8"/>
    `),
    tdes_c_sweep: wrap('tdes_c_sweep','#261036','#100718','#f59e0b',65,56,`
      <ellipse cx="65" cy="62" rx="54" ry="9" fill="#a855f7" opacity="0.45"/>
      <path d="M12 64 L32 50 L44 62 L65 44 L86 62 L98 50 L118 64" stroke="#fde047" stroke-width="2.8" fill="none" stroke-linejoin="round"/>
      <rect x="46" y="14" width="38" height="24" rx="4" fill="#5b21b6" stroke="#e9d5ff" stroke-width="2.2"/>
      <path d="M65 38 V58" stroke="#94a3b8" stroke-width="6" stroke-linecap="round"/>
    `),
    tdes_c_compat: wrap('tdes_c_compat','#1b0830','#090312','#e879f9',65,38,`
      <g opacity="0.52">${tdesHelm(32,36,0.85)}</g>
      <path d="M18 60 Q64 8 118 18 Q76 34 38 66 Z" fill="rgba(232,121,249,0.78)" stroke="#fae8ff" stroke-width="2" stroke-dasharray="6 3"/>
      <circle cx="96" cy="46" r="3" fill="#f0abfc"/><circle cx="76" cy="54" r="2.2" fill="#d8b4fe"/>
    `),
    tdes_c_iron_wave: wrap('tdes_c_iron_wave','#1b1338','#090a1c','#38bdf8',70,38,`
      ${tdesShield(36,40,1.0)}
      <path d="M56 14 Q92 22 118 14 Q98 38 122 58 Q88 52 56 64 Q74 38 56 14 Z" fill="#7c3aed" stroke="#bae6fd" stroke-width="2.2"/>
      <path d="M66 38 H112" stroke="#e0f2fe" stroke-width="2.5" stroke-linecap="round"/>
    `),
    tdes_c_burn_shield: wrap('tdes_c_burn_shield','#300e26','#140610','#fb923c',65,42,`
      <path d="M30 72 C28 38 50 24 65 4 C80 24 102 38 100 72 Z" fill="#c026d3" opacity="0.65"/>
      <path d="M44 72 C42 48 56 36 65 20 C74 36 88 48 86 72 Z" fill="#f97316"/>
      ${tdesShield(65,42,1.0)}
    `),
    tdes_c_ember_strike: wrap('tdes_c_ember_strike','#2c0d24','#12050f','#fbbf24',65,38,`
      <path d="M18 64 L106 10 L114 18 L30 68 Z" fill="#a855f7" stroke="#fde047" stroke-width="2"/>
      <circle cx="38" cy="24" r="3" fill="#fde047"/><circle cx="56" cy="18" r="2.2" fill="#fb923c"/>
      <circle cx="88" cy="52" r="3.4" fill="#f0abfc"/><circle cx="102" cy="36" r="2.6" fill="#fde047"/>
      <circle cx="72" cy="60" r="2.5" fill="#fb923c"/><circle cx="28" cy="42" r="2.2" fill="#e879f9"/>
    `),
    tdes_c_phantom_wall: wrap('tdes_c_phantom_wall','#160929','#080312','#c084fc',65,38,`
      <polygon points="65,8 104,24 96,62 65,70 34,62 26,24" fill="rgba(147,51,234,0.22)" stroke="#e879f9" stroke-width="2.4" stroke-dasharray="7 4"/>
      <polygon points="65,18 90,30 84,54 65,60 46,54 40,30" fill="rgba(240,171,252,0.18)" stroke="#fae8ff" stroke-width="1.6"/>
      <circle cx="65" cy="38" r="7" fill="#f0abfc" opacity="0.75"/>
    `),
    tdes_c_taunt: wrap('tdes_c_taunt','#310b26','#130410','#f43f5e',65,38,`
      <circle cx="65" cy="38" r="34" fill="none" stroke="#f43f5e" stroke-width="2.2" stroke-dasharray="10 5"/>
      <circle cx="65" cy="38" r="23" fill="none" stroke="#f0abfc" stroke-width="2.6"/>
      ${tdesHelm(65,38,1.0)}
    `),
    tdes_c_cycle_step: wrap('tdes_c_cycle_step','#201038','#0c0618','#d8b4fe',65,42,`
      <ellipse cx="28" cy="58" rx="18" ry="6" fill="#4c1d95" stroke="#c084fc" stroke-width="1.8"/>
      <ellipse cx="65" cy="42" rx="18" ry="6" fill="#6b21a8" stroke="#e879f9" stroke-width="2"/>
      <ellipse cx="102" cy="26" rx="18" ry="6" fill="#9333ea" stroke="#fde047" stroke-width="2.2"/>
      <path d="M28 52 Q46 30 65 36 Q84 14 102 20" stroke="#fde047" stroke-width="2.5" fill="none" stroke-dasharray="4 3"/>
    `),
    tdes_u_mitm: wrap('tdes_u_mitm','#1a1238','#0a071a','#f0abfc',72,38,`
      ${tdesShield(44,40,1.05)}
      <polygon points="60,26 118,16 64,38" fill="#e0f2fe" stroke="#c084fc" stroke-width="1.6"/>
      <polygon points="62,40 122,42 62,50" fill="#fde047" stroke="#a855f7" stroke-width="1.6"/>
      <polygon points="60,52 114,64 56,60" fill="#f0abfc" stroke="#fff" stroke-width="1.4"/>
    `),
    tdes_u_rev: wrap('tdes_u_rev','#0f1c36','#160926','#7dd3fc',65,38,`
      <path d="M6 52 Q36 10 68 38 T124 22 V76 H6 Z" fill="rgba(56,189,248,0.34)" stroke="#bae6fd" stroke-width="2.4"/>
      <path d="M6 62 Q42 28 74 48 T124 38" stroke="#e879f9" stroke-width="3.5" fill="none"/>
      ${tdesShield(36,36,0.8)}
      <circle cx="96" cy="24" r="4" fill="#fef08a"/><circle cx="76" cy="18" r="2.5" fill="#fff"/>
    `),
    tdes_u_pgp: wrap('tdes_u_pgp','#1b1330','#0a0814','#eab308',65,42,`
      <path d="M12 76 V26 H30 V36 H48 V26 H82 V36 H100 V26 H118 V76 Z" fill="#312e81" stroke="#a5b4fc" stroke-width="2"/>
      <rect x="52" y="38" width="26" height="24" rx="4" fill="#eab308" stroke="#fef9c3" stroke-width="2"/>
      <path d="M58 38 V30 A7 7 0 0 1 72 30 V38" fill="none" stroke="#fde047" stroke-width="3.2"/>
      <circle cx="65" cy="50" r="3" fill="#451a03"/>
      ${tdesHelm(65,18,0.62)}
    `),
    tdes_u_cbc: wrap('tdes_u_cbc','#1e1142','#0a061c','#38bdf8',70,38,`
      <path d="M10 20 H54 M6 38 H46 M10 56 H54" stroke="#7dd3fc" stroke-width="3.5" stroke-linecap="round"/>
      ${tdesShield(82,38,1.35)}
      <path d="M106 16 Q124 38 106 60" stroke="#fef08a" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    `),
    tdes_u_void_armor: wrap('tdes_u_void_armor','#18062b','#080212','#e879f9',65,38,`
      <path d="M20 38 Q65 4 110 38 Q65 72 20 38 Z" fill="#2e1065" stroke="#e879f9" stroke-width="2.5"/>
      <circle cx="65" cy="38" r="14" fill="#581c87" stroke="#f0abfc" stroke-width="2"/>
      ${tdesHelm(65,38,0.65)}
      <circle cx="26" cy="18" r="2.5" fill="#fde047"/><circle cx="104" cy="58" r="2.5" fill="#f0abfc"/>
    `),
    tdes_u_phantom_blow: wrap('tdes_u_phantom_blow','#210a38','#0b0314','#d8b4fe',65,36,`
      <path d="M24 64 L66 36" stroke="#c084fc" stroke-width="7" stroke-linecap="round" opacity="0.8"/>
      <polygon points="52,8 102,22 92,56 42,42" fill="rgba(168,85,247,0.52)" stroke="#fae8ff" stroke-width="2.4" stroke-dasharray="6 3"/>
      <path d="M90 54 L112 64 M98 38 L120 38" stroke="#f0abfc" stroke-width="2.8" stroke-linecap="round"/>
    `),
    tdes_u_dark_draw: wrap('tdes_u_dark_draw','#1c0c2b','#0a0412','#c084fc',65,42,`
      <ellipse cx="65" cy="60" rx="46" ry="10" fill="none" stroke="#a855f7" stroke-width="2.2" stroke-dasharray="6 4"/>
      <rect x="52" y="12" width="26" height="38" rx="3" fill="#581c87" stroke="#fae8ff" stroke-width="2.2"/>
      <polygon points="65,20 70,31 65,42 60,31" fill="#fde047"/>
      <path d="M28 60 Q46 42 52 30 M102 60 Q84 42 78 30" stroke="#e879f9" stroke-width="2.4" fill="none"/>
    `),
    tdes_u_sacrifice: wrap('tdes_u_sacrifice','#300b22','#14050e','#fb923c',65,42,`
      <rect x="20" y="24" width="22" height="30" rx="3" fill="#7c2d12" stroke="#fb923c" stroke-width="2" transform="rotate(-14 31 39)"/>
      <path d="M44 40 Q60 22 72 38" stroke="#fde047" stroke-width="3" fill="none" stroke-dasharray="4 2"/>
      <path d="M72 48 C76 22 104 22 114 48 L96 64 L74 58 Z" fill="#6b21a8" stroke="#fef08a" stroke-width="2.4"/>
      <path d="M84 34 L102 42" stroke="#f0abfc" stroke-width="2.2"/>
    `),
    tdes_u_ghost_flame: wrap('tdes_u_ghost_flame','#1c0730','#090212','#a855f7',65,44,`
      <path d="M16 76 C14 48 28 36 32 16 C38 36 48 48 46 76 Z" fill="#7e22ce"/>
      <path d="M46 76 C42 40 58 24 65 4 C72 24 88 40 84 76 Z" fill="#c026d3"/>
      <path d="M84 76 C82 48 94 36 98 18 C104 36 116 48 114 76 Z" fill="#7e22ce"/>
      <path d="M56 76 C56 54 62 42 65 28 C68 42 74 54 74 76 Z" fill="#fae8ff"/>
    `),
    tdes_u_fortify: wrap('tdes_u_fortify','#141e3b','#090d1c','#38bdf8',65,38,`
      <g opacity="0.55">${tdesShield(46,42,0.95)}</g>
      ${tdesShield(72,42,1.08)}
      <path d="M98 54 V20 M88 30 L98 18 L108 30" stroke="#7dd3fc" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    `),
    tdes_r_3key: wrap('tdes_r_3key','#1c1033','#090614','#fde047',65,38,`
      <path d="M14 76 V22 L28 10 L42 22 V76 M50 76 V16 L65 4 L80 16 V76 M88 76 V22 L102 10 L116 22 V76" fill="#312e81" stroke="#c4b5fd" stroke-width="2"/>
      <path d="M56 76 V52 Q65 42 74 52 V76 Z" fill="#fde047"/>
      <circle cx="28" cy="34" r="3" fill="#f0abfc"/><circle cx="102" cy="34" r="3" fill="#f0abfc"/>
    `),
    tdes_r_triple: wrap('tdes_r_triple','#2b0a2c','#120414','#f0abfc',65,38,`
      <path d="M14 60 L96 8" stroke="#f0abfc" stroke-width="7" stroke-linecap="round"/>
      <path d="M24 66 L108 14" stroke="#fde047" stroke-width="7" stroke-linecap="round"/>
      <path d="M36 70 L118 22" stroke="#c084fc" stroke-width="7" stroke-linecap="round"/>
      <path d="M14 60 L96 8 M24 66 L108 14 M36 70 L118 22" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
    `),
    tdes_r_eternal: wrap('tdes_r_eternal','#2b0e47','#110520','#fde047',65,38,`
      <circle cx="65" cy="38" r="30" fill="none" stroke="#f0abfc" stroke-width="2.4" stroke-dasharray="6 3"/>
      <polygon points="65,8 92,38 65,68 38,38" fill="#7e22ce" stroke="#fde047" stroke-width="2.6"/>
      <polygon points="65,18 81,38 65,58 49,38" fill="#e879f9"/>
      <circle cx="65" cy="38" r="7" fill="#fef9c3"/>
    `),
    tdes_r_ash_burst: wrap('tdes_r_ash_burst','#290b24','#110410','#fbbf24',65,38,`
      <polygon points="48,0 82,0 92,76 38,76" fill="#a855f7" opacity="0.35"/>
      <path d="M60 4 H70 L73 50 L65 68 L57 50 Z" fill="#fef08a" stroke="#c026d3" stroke-width="2"/>
      <path d="M46 18 H84" stroke="#e879f9" stroke-width="4.5" stroke-linecap="round"/>
      <circle cx="28" cy="24" r="3" fill="#fb923c"/><circle cx="102" cy="28" r="3.5" fill="#fde047"/><circle cx="34" cy="56" r="2.5" fill="#f0abfc"/><circle cx="96" cy="58" r="2.8" fill="#fb923c"/>
    `),
    tdes_r_soul_pyre: wrap('tdes_r_soul_pyre','#360926','#140410','#f97316',65,44,`
      <path d="M24 76 C18 36 48 22 65 2 C82 22 112 36 106 76 Z" fill="#c026d3"/>
      <path d="M40 76 C38 46 54 34 65 18 C76 34 92 46 90 76 Z" fill="#f97316"/>
      <path d="M52 76 C52 58 60 48 65 36 C70 48 78 58 78 76 Z" fill="#fef08a"/>
      <rect x="16" y="18" width="14" height="20" rx="2" fill="#581c87" stroke="#fde047" stroke-width="1.5" transform="rotate(-24 23 28)"/>
      <rect x="100" y="20" width="14" height="20" rx="2" fill="#581c87" stroke="#fde047" stroke-width="1.5" transform="rotate(24 107 30)"/>
      ${tdesHelm(65,56,0.68)}
    `),
    tdes_r_void_bastion: wrap('tdes_r_void_bastion','#1b0e36','#0a0618','#4ade80',65,36,`
      <path d="M30 76 V34 Q65 2 100 34 V76 Z" fill="#1e1b4b" stroke="#fde047" stroke-width="2.6"/>
      <path d="M44 76 V40 Q65 18 86 40 V76 Z" fill="rgba(74,222,128,0.28)" stroke="#86efac" stroke-width="1.8"/>
      <path d="M65 28 V60 M53 44 H77" stroke="#bbf7d0" stroke-width="4" stroke-linecap="round"/>
    `),


    // 各卡以自身主題作圖，保留卡牌框架共用。
    tdes_u_focus: wrap('tdes_u_focus','#2b1d46','#0b101e','#ffe2a2',67,34,`
      <path d="M12 65 L31 48 L45 54 L56 40 M118 65 L97 48 L85 54 L74 40" fill="none" stroke="#785da9" stroke-width="2"/>
      <path d="M25 37 Q65 6 105 37 Q65 66 25 37Z" fill="#34255e" stroke="#b4a0eb" stroke-width="2"/>
      <circle cx="65" cy="37" r="14" fill="#100e24" stroke="#fde4a4" stroke-width="2.3"/>
      <path d="M65 4 V20 M65 54 V71 M13 37 H30 M100 37 H117" stroke="#e6bb64" stroke-width="2" stroke-linecap="round"/>
      <path d="M65 27 L70 37 L65 47 L60 37Z" fill="#fff4c9"/>
      <path d="M46 12 H34 V23 M84 12 H96 V23 M34 52 V63 H46 M96 52 V63 H84" fill="none" stroke="#76649c" stroke-width="1.5"/>
    `),
    tdes_u_contract: wrap('tdes_u_contract','#362237','#100d1b','#fbc0dc',62,39,`
      <path d="M27 15 Q23 7 35 7 L97 12 L94 52 Q94 62 83 63 L36 66 Q23 66 24 55 L84 48 L89 16Z" fill="#eaccab" stroke="#7f5263" stroke-width="2.2"/>
      <path d="M35 7 Q46 8 45 17 L33 21 M84 49 Q71 49 76 57 L83 63" fill="#92617f" stroke="#603c58" stroke-width="2"/>
      <path d="M49 24 L79 22 M47 31 L76 29 M45 39 L71 37 M44 48 Q55 39 59 47 L70 43" fill="none" stroke="#725467" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M84 53 L76 67 L86 64 L90 74 L97 61" fill="#a23a77"/>
      <path d="M93 45 L101 48 L104 57 L97 66 L85 66 L79 58 L83 50Z" fill="#852850" stroke="#f6a7c1" stroke-width="1.8"/>
      <path d="M87 55 L91 59 L97 52" fill="none" stroke="#ffdec1" stroke-width="1.6"/>
    `),
    tdes_u_omniscience: wrap('tdes_u_omniscience','#241846','#100b1d','#e9c4fa',66,35,`
      <path d="M65 65 Q44 62 14 68 L23 48 Q45 43 65 56 Q87 43 107 48 L116 68 Q86 62 65 65Z" fill="#a698c9" stroke="#f0d6fc" stroke-width="2"/>
      <path d="M65 56 V66 M27 54 Q47 51 57 57 M103 54 Q83 51 73 57" fill="none" stroke="#594975" stroke-width="2"/>
      <ellipse cx="65" cy="31" rx="33" ry="22" transform="rotate(-19 65 31)" fill="none" stroke="#d3a0f1" stroke-width="1.3" stroke-dasharray="3 3"/>
      <path d="M45 31 Q65 12 85 31 Q65 50 45 31Z" fill="#6944a9" stroke="#fae4ff" stroke-width="2"/>
      <circle cx="65" cy="31" r="7" fill="#f8e3ff" stroke="#b580e2" stroke-width="2"/>
      <path d="M65 7 V16 M42 16 L49 21 M89 15 L82 21 M30 30 H39 M91 30 H100" stroke="#f2c5e7" stroke-width="1.7"/>
    `),
    tdes_u_no_pain: wrap('tdes_u_no_pain','#2b243f','#13101e','#f4ada9',64,38,`
      <path d="M46 65 L32 45 L28 35 Q30 28 37 35 L44 40 L42 17 Q45 14 50 19 L55 34 L53 12 Q59 7 63 15 L67 32 L69 15 Q75 14 77 19 L78 36 L83 24 Q90 24 89 31 L87 53 L77 68Z" fill="#56426b" stroke="#dfbee5" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M47 60 L84 48 M42 51 L85 40 M51 64 L81 56" stroke="#dfc8c7" stroke-width="4" opacity=".76"/>
      <path d="M36 31 L24 15 L31 13 L37 5 L45 20 M93 46 L114 37 L108 48 L118 51 L94 55" fill="none" stroke="#ffab98" stroke-width="1.8"/>
      <path d="M50 41 Q65 33 77 38 M21 58 L30 55 M100 15 L96 22" fill="none" stroke="#f8d6a4" stroke-width="2" stroke-linecap="round"/>
    `),
    tdes_u_body_slam: wrap('tdes_u_body_slam','#30214d','#111126','#cdbaff',85,39,`
      <path d="M6 24 L39 30 M7 48 L44 47 M20 64 L53 55 M11 37 L47 39" stroke="#ad8ddb" stroke-width="2.2" opacity=".72" stroke-linecap="round"/>
      <path d="M50 60 L36 53 L51 42 L56 30 L70 32 L75 41 L94 46 L95 58 L80 61 L68 53 L62 61 L48 66Z" fill="#6949a5" stroke="#d4bbf0" stroke-width="2.3" stroke-linejoin="round"/>
      <path d="M63 32 L60 20 L69 10 L82 12 L90 24 L82 36 L75 38Z" fill="#442c75" stroke="#eed9ff" stroke-width="2"/>
      <path d="M72 22 L85 23 M59 39 L69 40 L76 47 L67 54 M44 54 L55 50" fill="none" stroke="#e0bcfa" stroke-width="2.4"/>
      <path d="M92 31 L109 19 L106 33 L126 37 L109 43 L119 57 L100 52 M99 27 L104 13 M113 29 L124 22 M117 52 L125 62" fill="none" stroke="#fff1b9" stroke-width="2.4" stroke-linecap="round"/>
    `),
    tdes_u_tamper: wrap('tdes_u_tamper','#331636','#110c1e','#fc9cdc',75,37,`
      <path d="M13 16 L47 10 L55 53 L21 59Z" fill="#2f355b" stroke="#9f97e2" stroke-width="2"/>
      <path d="M45 23 L80 17 L88 60 L53 65Z" fill="#4b2867" stroke="#c89de6" stroke-width="2"/>
      <path d="M77 10 L110 17 L103 61 L70 54Z" fill="#54204b" stroke="#fab4db" stroke-width="2.2"/>
      <path d="M23 26 L36 22 L29 39 L45 34 M57 34 L68 30 L62 47 L78 42 M86 22 L100 25 L88 38 L104 39" fill="none" stroke="#ffe1b7" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M7 44 H17 M3 51 H17 M94 48 H119 M103 54 H126 M31 64 H45 M93 66 H104" stroke="#ff83b5" stroke-width="2" opacity=".8"/>
      <path d="M116 8 L118 15 L125 16 L118 19 L115 26 L113 19 L106 17 L113 14Z" fill="#ffd1ef"/>
    `),
    tdes_u_steady: wrap('tdes_u_steady','#183344','#0a111f','#88dfd4',66,37,`
      <path d="M33 43 V28 Q33 9 65 9 Q97 9 97 28 V43 L65 68Z" fill="#23455d" stroke="#b5f5ed" stroke-width="2.4"/>
      <path d="M42 40 V29 Q42 17 65 17 Q88 17 88 29 V40 L65 58Z" fill="#13243f" stroke="#73b1c4" stroke-width="1.7"/>
      <path d="M56 35 V29 Q65 20 74 29 V35 M52 35 H78 V49 H52Z" fill="#4e9fa9" stroke="#dcfff5" stroke-width="2"/>
      <path d="M65 39 V45" stroke="#172c49" stroke-width="3" stroke-linecap="round"/>
      <path d="M4 42 H15 L21 29 L29 49 L34 37 M97 38 L103 31 L110 47 L115 36 H126" fill="none" stroke="#f8c18b" stroke-width="2.3" opacity=".86"/>
      <path d="M13 18 L19 23 M112 23 L119 16 M18 59 L25 54 M109 55 L117 60" stroke="#8ecece" stroke-width="1.5"/>
    `),
    tdes_u_blood: wrap('tdes_u_blood','#391823','#160b17','#f6899a',64,40,`
      <path d="M27 46 H103 L95 57 Q82 64 67 64 Q49 64 36 57Z" fill="#6d3b69" stroke="#bc8daa" stroke-width="2.2"/>
      <path d="M33 45 Q65 36 97 45 Q79 54 65 54 Q51 54 33 45Z" fill="#7e2e45" stroke="#ffc0bb" stroke-width="2"/>
      <path d="M56 64 L52 72 H81 L76 64" fill="#643d56" stroke="#ba89ae" stroke-width="1.7"/>
      <path d="M65 7 Q61 20 53 29 Q47 38 59 46 Q65 51 72 46 Q84 38 77 28 Q69 19 65 7Z" fill="#d54b67" stroke="#ffc9c3" stroke-width="2"/>
      <path d="M60 29 Q56 35 59 39 M37 17 L44 22 M95 17 L88 22 M23 38 L36 36 M94 36 L107 38" fill="none" stroke="#ffd2b9" stroke-width="1.9" stroke-linecap="round"/>
    `),
    tdes_r_rebirth: wrap('tdes_r_rebirth','#372342','#110f23','#ffd696',64,43,`
      <path d="M15 65 Q44 53 65 58 Q88 51 115 65" fill="none" stroke="#a285be" stroke-width="2"/>
      <path d="M65 64 Q57 52 65 37 Q72 20 90 13 Q83 25 92 30 Q105 24 118 15 Q108 38 93 43 Q91 49 75 55 L65 64Z" fill="#dd7b8e" stroke="#ffd493" stroke-width="2"/>
      <path d="M72 42 Q67 21 40 13 Q46 27 37 31 Q24 26 12 16 Q22 38 37 43 Q42 50 59 54" fill="#985bb1" stroke="#efc5fa" stroke-width="2"/>
      <path d="M65 58 Q72 52 73 41 L80 29 L71 31 Q66 23 64 15 Q56 26 57 36 Q48 40 51 49 Q54 56 65 58Z" fill="#ffba84" stroke="#ffeccc" stroke-width="2"/>
      <path d="M63 47 L66 38 L70 46 L66 53Z" fill="#fff4bd"/>
      <circle cx="30" cy="62" r="2" fill="#ffca9d"/><circle cx="94" cy="59" r="2" fill="#ffca9d"/><circle cx="65" cy="8" r="2" fill="#fff4ce"/>
    `),
    tdes_r_leaker: wrap('tdes_r_leaker','#16243a','#090d18','#92c8ee',68,44,`
      <path d="M26 66 L35 44 L51 17 L66 8 L84 18 L99 44 L108 66Z" fill="#343851" stroke="#869dc5" stroke-width="2.3"/>
      <path d="M50 33 L66 19 L84 32 L77 49 L57 49Z" fill="#100f20" stroke="#a1b4d0" stroke-width="1.7"/>
      <path d="M56 35 Q61 32 64 38 M70 38 Q74 32 80 35" fill="none" stroke="#c8ecff" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M68 63 Q78 62 91 48 L102 44 L97 51 L103 57 L98 63 L86 66Z" fill="#78689a" stroke="#c6b5e5" stroke-width="1.8"/>
      <path d="M91 42 L115 35 L121 52 L96 59Z" fill="#d2e2ed" stroke="#88aac9" stroke-width="1.8"/>
      <path d="M94 44 L106 48 L117 38 M12 26 H27 M9 34 H24 M111 19 H121 M108 25 H125" fill="none" stroke="#7ecde2" stroke-width="1.6"/>
    `),
    tdes_r_barricade: wrap('tdes_r_barricade','#292341','#0e101d','#ead1ff',68,39,`
      <path d="M17 60 V24 H27 V15 H40 V24 H51 V15 H65 V24 H77 V15 H91 V24 H103 V15 H114 V60Z" fill="#605077" stroke="#dbc4eb" stroke-width="2.3" stroke-linejoin="round"/>
      <path d="M19 36 H113 M19 46 H113 M19 56 H113 M35 25 V36 M63 25 V36 M88 25 V36 M49 36 V46 M79 36 V46 M35 46 V56 M62 46 V56 M92 46 V56" fill="none" stroke="#292440" stroke-width="2"/>
      <path d="M53 60 V42 Q66 32 79 42 V60Z" fill="#151728" stroke="#bea8db" stroke-width="2"/>
      <path d="M61 45 V59 M70 45 V59 M55 51 H77 M8 64 H121" stroke="#9a85b4" stroke-width="1.6"/>
      <path d="M6 37 L13 40 L8 44 M125 37 L118 41 L125 46" stroke="#fbe6b4" stroke-width="2" fill="none"/>
    `),
    tdes_r_block_power: wrap('tdes_r_block_power','#302143','#0f0b1c','#f7bff4',66,36,`
      <path d="M29 19 L66 8 L100 20 L94 49 L67 68 L40 51Z" fill="#504287" stroke="#e7cffc" stroke-width="2.7" stroke-linejoin="round"/>
      <path d="M38 24 L66 15 L91 25 L85 46 L67 58 L47 45Z" fill="#292e61" stroke="#bda0e5" stroke-width="2"/>
      <path d="M68 18 L52 41 H64 L57 58 L82 34 H69 L76 23Z" fill="#ffcf97" stroke="#f6adcd" stroke-width="2"/>
      <path d="M10 22 L25 30 M4 37 L22 38 M11 55 L26 49 M108 25 L124 14 M107 37 L126 38 M105 48 L122 57" stroke="#f6b7f0" stroke-width="2.1" stroke-linecap="round"/>
    `),
    uni_r_bookworm: wrap('uni_r_bookworm','#342e25','#131027','#f2d691',70,38,`
      <path d="M20 58 H113 M17 62 H116" stroke="#987157" stroke-width="2.5"/>
      <path d="M21 19 H34 V57 H21Z M37 15 H48 V57 H37Z M49 22 L58 19 L69 53 L60 57Z" fill="#6481a3" stroke="#cbbec9" stroke-width="1.5"/>
      <path d="M25 25 H30 M25 47 H30 M40 23 H46 M40 51 H46 M54 28 L59 26" stroke="#e9d1a4" stroke-width="1.6"/>
      <path d="M82 56 Q72 49 58 52 L63 32 Q75 29 84 40 Q98 28 112 32 L117 53 Q98 49 82 56Z" fill="#e1c899" stroke="#fdedc4" stroke-width="2"/>
      <path d="M84 40 L82 56 M67 36 Q76 36 80 40 M66 44 Q74 44 78 47 M93 42 Q100 37 108 37 M92 49 Q99 44 110 45" fill="none" stroke="#96744e" stroke-width="1.5"/>
      <path d="M93 13 L95 20 L102 23 L95 25 L93 33 L90 26 L83 23 L90 21Z M74 10 L75 15 L80 16 L75 18 L74 23 L72 18 L68 16 L72 15Z" fill="#ffedb9"/>
    `),
    cur_weakling_proof: wrap('cur_weakling_proof','#302532','#100c16','#c19bb6',64,35,`
      <path d="M34 14 L91 10 L97 55 L70 65 L38 62Z" fill="#b6a2a6" stroke="#e7cbd8" stroke-width="2"/>
      <path d="M43 23 L83 19 M44 30 L76 28 M46 37 L65 35 M47 45 L61 44" fill="none" stroke="#715e72" stroke-width="2"/>
      <path d="M68 62 L62 72 L72 69 L78 74 L84 62" fill="#6e4f72"/>
      <path d="M74 37 L86 42 L90 54 L82 64 L68 65 L60 56 L64 44Z" fill="#694259" stroke="#bc8f9f" stroke-width="2"/>
      <path d="M73 42 L68 52 L76 51 L70 61 M84 45 L78 52 L83 61" fill="none" stroke="#e7a1ae" stroke-width="1.6"/>
      <path d="M94 30 L117 45 M18 52 L36 47 M17 19 L30 25" stroke="#967b99" stroke-width="1.5" opacity=".7"/>
    `),

    // ==================== AES 矩陣師（30 張獨立插畫：蒼藍菱形面具・4x4 矩陣・星藍光束） ====================
    aes_sub: wrap('aes_sub','#08253d','#040f1c','#38bdf8',70,38,`
      ${aesMask(28,38,0.82)}
      <rect x="56" y="12" width="52" height="52" rx="4" fill="rgba(14,165,233,0.16)" stroke="#38bdf8" stroke-width="2"/>
      <path d="M73 12V64 M91 12V64 M56 29H108 M56 47H108" stroke="#7dd3fc" stroke-width="1.4"/>
      <rect x="74" y="30" width="16" height="16" fill="#38bdf8" stroke="#fff" stroke-width="1.5"/>
    `),
    aes_shift: wrap('aes_shift','#092038','#050d1a','#7dd3fc',65,38,`
      <path d="M16 16 H94 L84 10 M28 32 H108 L98 26 M18 48 H98 L88 42 M32 64 H114 L104 58" stroke="#38bdf8" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M16 16 H94 M28 32 H108" stroke="#e0f2fe" stroke-width="1.4" fill="none"/>
      ${aesMask(24,38,0.68)}
    `),
    aes_mix: wrap('aes_mix','#07233b','#040d18','#0ea5e9',65,38,`
      <rect x="24" y="6" width="12" height="64" rx="4" fill="#0284c7" opacity="0.75"/>
      <rect x="48" y="6" width="12" height="64" rx="4" fill="#38bdf8" opacity="0.85"/>
      <rect x="72" y="6" width="12" height="64" rx="4" fill="#7dd3fc" opacity="0.85"/>
      <rect x="96" y="6" width="12" height="64" rx="4" fill="#0ea5e9" opacity="0.75"/>
      <path d="M10 38 Q40 16 65 38 T120 38" stroke="#fef08a" stroke-width="3.6" fill="none"/>
    `),
    aes_ark: wrap('aes_ark','#0a2238','#10131e','#fde047',65,38,`
      <rect x="42" y="14" width="46" height="46" rx="5" fill="rgba(14,165,233,0.22)" stroke="#38bdf8" stroke-width="2.2"/>
      <circle cx="48" cy="38" r="12" fill="none" stroke="#fde047" stroke-width="4"/>
      <path d="M60 38 H108 M86 38 V50 M98 38 V48" stroke="#fde047" stroke-width="4.2" stroke-linecap="round"/>
      <circle cx="48" cy="38" r="4" fill="#e0f2fe"/>
    `),
    aes_c_byte: wrap('aes_c_byte','#062038','#030c17','#7dd3fc',72,38,`
      ${aesMask(26,40,0.8)}
      <path d="M40 62 Q78 12 122 14 Q86 34 52 68 Z" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2"/>
      <path d="M48 56 Q80 22 114 20" stroke="#fff" stroke-width="2" fill="none"/>
    `),
    aes_c_row: wrap('aes_c_row','#081b33','#040b18','#38bdf8',65,38,`
      <ellipse cx="65" cy="46" rx="46" ry="18" fill="none" stroke="#38bdf8" stroke-width="2.2" stroke-dasharray="6 4"/>
      <g opacity="0.38">${aesMask(34,36,0.75)}</g>
      <path d="M46 36 H82" stroke="#bae6fd" stroke-width="3" stroke-dasharray="5 3"/>
      ${aesMask(94,36,0.85)}
    `),
    aes_c_col: wrap('aes_c_col','#072642','#040d1a','#38bdf8',65,38,`
      <circle cx="65" cy="38" r="28" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-dasharray="8 4"/>
      <circle cx="65" cy="38" r="17" fill="#0284c7" stroke="#bae6fd" stroke-width="2.4"/>
      <path d="M65 4 V18 M65 58 V72 M18 38 H44 M86 38 H112" stroke="#e0f2fe" stroke-width="3" stroke-linecap="round"/>
      <circle cx="65" cy="38" r="7" fill="#fff"/>
    `),
    aes_c_key: wrap('aes_c_key','#0b2436','#06101a','#fde047',65,38,`
      <path d="M22 18 L44 12 L66 18 V44 C66 56 55 64 44 68 C33 64 22 56 22 44 Z" fill="#0369a1" stroke="#7dd3fc" stroke-width="2.2"/>
      <path d="M74 62 L114 14 L120 20 L82 66 Z" fill="#bae6fd" stroke="#38bdf8" stroke-width="1.8"/>
      <circle cx="44" cy="38" r="7" fill="none" stroke="#fde047" stroke-width="2.6"/>
      <path d="M51 38 H62" stroke="#fde047" stroke-width="2.6"/>
    `),
    aes_c_spark: wrap('aes_c_spark','#07192e','#030914','#7dd3fc',65,38,`
      <path d="M10 52 L40 24 L52 42 L80 14 L92 34 L122 18" stroke="#38bdf8" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M10 52 L40 24 L52 42 L80 14 L92 34 L122 18" stroke="#ffffff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="80" cy="14" r="4" fill="#fde047"/>
    `),
    aes_c_prism: wrap('aes_c_prism','#081c33','#040c17','#bae6fd',65,38,`
      <line x1="6" y1="42" x2="50" y2="38" stroke="#ffffff" stroke-width="3.5"/>
      <path d="M78 34 L124 18 M78 38 L124 38 M78 42 L124 58" stroke="#38bdf8" stroke-width="3" opacity="0.9"/>
      <polygon points="65,8 94,64 36,64" fill="rgba(56,189,248,0.32)" stroke="#e0f2fe" stroke-width="2.6"/>
      ${aesMask(65,44,0.58)}
    `),
    aes_c_pulse: wrap('aes_c_pulse','#061d36','#030c18','#38bdf8',65,38,`
      <circle cx="65" cy="38" r="32" fill="none" stroke="#0ea5e9" stroke-width="2"/>
      <circle cx="65" cy="38" r="22" fill="none" stroke="#38bdf8" stroke-width="2.6"/>
      <circle cx="65" cy="38" r="12" fill="none" stroke="#bae6fd" stroke-width="2.6"/>
      <rect x="57" y="30" width="16" height="16" rx="2" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.8"/>
    `),
    aes_c_lock: wrap('aes_c_lock','#0a1e36','#060e1c','#fde047',65,38,`
      <circle cx="65" cy="38" r="26" fill="none" stroke="#38bdf8" stroke-width="2.4" stroke-dasharray="10 4"/>
      <path d="M65 6 V18 M65 58 V70 M32 38 H44 M86 38 H98" stroke="#7dd3fc" stroke-width="2.8" stroke-linecap="round"/>
      <rect x="54" y="35" width="22" height="18" rx="3" fill="#0284c7" stroke="#fde047" stroke-width="2"/>
      <path d="M59 35 V29 A6 6 0 0 1 71 29 V35" fill="none" stroke="#fde047" stroke-width="2.6"/>
    `),
    aes_c_scan: wrap('aes_c_scan','#062436','#030f18','#2dd4bf',65,38,`
      <path d="M22 12 V64 M44 12 V64 M66 12 V64 M88 12 V64 M110 12 V64 M14 24 H116 M14 52 H116" stroke="#0ea5e9" stroke-width="1.3" opacity="0.45"/>
      <rect x="10" y="32" width="110" height="12" fill="#2dd4bf" opacity="0.32"/>
      <line x1="8" y1="38" x2="122" y2="38" stroke="#99f6e4" stroke-width="3.2"/>
      <circle cx="44" cy="38" r="4" fill="#fef08a"/><circle cx="88" cy="38" r="4" fill="#fef08a"/>
    `),
    aes_c_lance: wrap('aes_c_lance','#061a33','#030a17','#bae6fd',75,38,`
      <polygon points="10,22 118,26 10,32" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.6"/>
      <polygon points="18,46 124,50 18,56" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="1.6"/>
      <path d="M22 27 H106 M30 51 H112" stroke="#fff" stroke-width="2"/>
    `),
    aes_u_gf: wrap('aes_u_gf','#08233d','#040f1c','#38bdf8',65,38,`
      <polygon points="65,8 92,23 92,53 65,68 38,53 38,23" fill="none" stroke="#38bdf8" stroke-width="2.2"/>
      <polygon points="65,16 86,38 65,60 44,38" fill="rgba(56,189,248,0.3)" stroke="#fde047" stroke-width="2.2"/>
      <circle cx="65" cy="38" r="6" fill="#fef08a"/>
      <circle cx="38" cy="23" r="3" fill="#7dd3fc"/><circle cx="92" cy="23" r="3" fill="#7dd3fc"/><circle cx="38" cy="53" r="3" fill="#7dd3fc"/><circle cx="92" cy="53" r="3" fill="#7dd3fc"/>
    `),
    aes_u_xor: wrap('aes_u_xor','#0a2240','#040c1a','#fef08a',65,38,`
      <circle cx="65" cy="38" r="24" fill="rgba(14,165,233,0.3)" stroke="#7dd3fc" stroke-width="3.6"/>
      <path d="M65 14 V62 M41 38 H89" stroke="#fef08a" stroke-width="4.2" stroke-linecap="round"/>
      <path d="M26 14 L42 24 M104 14 L88 24 M26 62 L42 52 M104 62 L88 52" stroke="#38bdf8" stroke-width="2.4" stroke-linecap="round"/>
    `),
    aes_u_fast: wrap('aes_u_fast','#072638','#03101a','#2dd4bf',65,38,`
      <path d="M8 52 Q36 16 65 38 T122 22" stroke="#2dd4bf" stroke-width="4.2" fill="none" stroke-linecap="round"/>
      <path d="M8 62 Q40 28 68 48 T122 36" stroke="#38bdf8" stroke-width="3" fill="none" stroke-linecap="round"/>
      <rect x="44" y="16" width="18" height="26" rx="3" fill="#0369a1" stroke="#bae6fd" stroke-width="1.8" transform="rotate(-14 53 29)"/>
      <rect x="68" y="14" width="18" height="26" rx="3" fill="#0284c7" stroke="#fef08a" stroke-width="1.8" transform="rotate(12 77 27)"/>
    `),
    aes_u_128: wrap('aes_u_128','#072642','#040d1c','#38bdf8',65,38,`
      <path d="M6 56 Q34 10 68 34 Q96 54 124 18 L124 76 L6 76 Z" fill="#0284c7" opacity="0.58"/>
      <path d="M6 56 Q34 10 68 34 Q96 54 124 18" stroke="#bae6fd" stroke-width="3.6" fill="none"/>
      <circle cx="42" cy="24" r="9" fill="#0ea5e9" stroke="#fef08a" stroke-width="2"/><text x="38" y="29" fill="#fff" font-size="12" font-weight="900">1</text>
      <circle cx="88" cy="40" r="9" fill="#0ea5e9" stroke="#fef08a" stroke-width="2"/><text x="84" y="45" fill="#fff" font-size="12" font-weight="900">2</text>
    `),
    aes_u_dual_34: wrap('aes_u_dual_34','#081f3b','#040b18','#7dd3fc',65,38,`
      <ellipse cx="65" cy="38" rx="46" ry="18" fill="none" stroke="#38bdf8" stroke-width="3" transform="rotate(-20 65 38)"/>
      <ellipse cx="65" cy="38" rx="46" ry="18" fill="none" stroke="#bae6fd" stroke-width="3" transform="rotate(20 65 38)"/>
      ${aesMask(65,38,0.8)}
    `),
    aes_u_cascade: wrap('aes_u_cascade','#07223a','#040d18','#fde047',65,38,`
      <polygon points="24,26 36,38 24,50 12,38" fill="#0284c7" stroke="#bae6fd" stroke-width="2"/>
      <polygon points="65,22 79,38 65,54 51,38" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2.2"/>
      <polygon points="106,18 122,38 106,58 90,38" fill="#fde047" stroke="#fff" stroke-width="2.4"/>
      <path d="M36 38 H50 M79 38 H89" stroke="#fef08a" stroke-width="3.5" stroke-linecap="round"/>
    `),
    aes_u_matrix_wall: wrap('aes_u_matrix_wall','#081e36','#040b16','#38bdf8',65,42,`
      <rect x="14" y="46" width="24" height="24" rx="2" fill="#0369a1" stroke="#bae6fd" stroke-width="2"/>
      <rect x="40" y="46" width="24" height="24" rx="2" fill="#0284c7" stroke="#bae6fd" stroke-width="2"/>
      <rect x="66" y="46" width="24" height="24" rx="2" fill="#0369a1" stroke="#bae6fd" stroke-width="2"/>
      <rect x="92" y="46" width="24" height="24" rx="2" fill="#0284c7" stroke="#bae6fd" stroke-width="2"/>
      <rect x="27" y="20" width="24" height="24" rx="2" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="2"/>
      <rect x="53" y="20" width="24" height="24" rx="2" fill="#38bdf8" stroke="#ffffff" stroke-width="2.2"/>
      <rect x="79" y="20" width="24" height="24" rx="2" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="2"/>
    `),
    aes_u_overload: wrap('aes_u_overload','#0b2442','#040b18','#ffffff',70,38,`
      ${aesMask(24,38,0.82)}
      <polygon points="40,28 128,16 128,60 40,48" fill="#0ea5e9" opacity="0.62"/>
      <polygon points="40,34 128,28 128,48 40,42" fill="#e0f2fe"/>
      <path d="M52 24 L66 12 M78 52 L92 66 M94 22 L110 10" stroke="#fde047" stroke-width="2.4" stroke-linecap="round"/>
    `),
    aes_u_mana_flux: wrap('aes_u_mana_flux','#07233b','#030e1c','#38bdf8',65,38,`
      <path d="M36 22 A24 22 0 1 1 36 54" fill="none" stroke="#38bdf8" stroke-width="4" stroke-linecap="round"/>
      <path d="M94 54 A24 22 0 1 1 94 22" fill="none" stroke="#7dd3fc" stroke-width="4" stroke-linecap="round"/>
      <path d="M65 18 C65 18 79 34 79 44 A14 14 0 0 1 51 44 C51 34 65 18 65 18 Z" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="2"/>
      <circle cx="62" cy="44" r="4" fill="#fef08a"/>
    `),
    aes_u_nova: wrap('aes_u_nova','#081e3b','#030a18','#bae6fd',65,38,`
      <circle cx="42" cy="38" r="20" fill="none" stroke="#38bdf8" stroke-width="2.4"/>
      <circle cx="88" cy="38" r="20" fill="none" stroke="#fde047" stroke-width="2.4"/>
      <polygon points="42,22 46,34 58,38 46,42 42,54 38,42 26,38 38,34" fill="#e0f2fe"/>
      <polygon points="88,22 92,34 104,38 92,42 88,54 84,42 72,38 84,34" fill="#fef08a"/>
    `),
    aes_r_expand: wrap('aes_r_expand','#0b2444','#050d1c','#fde047',65,38,`
      <polygon points="65,4 94,14 106,38 94,62 65,72 36,62 24,38 36,14" fill="rgba(14,165,233,0.22)" stroke="#fde047" stroke-width="2.4"/>
      <polygon points="65,14 84,22 92,38 84,54 65,62 46,54 38,38 46,22" fill="rgba(56,189,248,0.28)" stroke="#bae6fd" stroke-width="2"/>
      <circle cx="65" cy="38" r="10" fill="#fef08a"/>
    `),
    aes_r_256: wrap('aes_r_256','#07233b','#030c18','#7dd3fc',65,42,`
      <path d="M18 72 A48 48 0 0 1 112 72 Z" fill="rgba(14,165,233,0.26)" stroke="#bae6fd" stroke-width="2.8"/>
      <path d="M36 72 A30 30 0 0 1 94 72" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-dasharray="6 4"/>
      <path d="M65 24 V72 M42 36 L65 50 L88 36" stroke="#7dd3fc" stroke-width="1.6" fill="none" opacity="0.65"/>
      ${aesMask(65,52,0.75)}
    `),
    aes_r_final: wrap('aes_r_final','#091d3b','#040914','#fde047',72,34,`
      <path d="M10 12 L94 56 L78 64 L6 26 Z" fill="#38bdf8" opacity="0.65"/>
      <path d="M16 18 L96 54" stroke="#fef08a" stroke-width="4" stroke-linecap="round"/>
      ${aesMask(92,50,0.85)}
      <circle cx="34" cy="54" r="3" fill="#bae6fd"/><circle cx="106" cy="20" r="3" fill="#fde047"/>
    `),
    aes_r_full_round: wrap('aes_r_full_round','#092847','#040f1e','#fef08a',65,38,`
      <rect x="37" y="10" width="56" height="56" rx="5" fill="rgba(56,189,248,0.22)" stroke="#fde047" stroke-width="2.6"/>
      <path d="M65 10 V66 M37 38 H93" stroke="#bae6fd" stroke-width="2"/>
      <circle cx="51" cy="24" r="6" fill="#38bdf8"/><circle cx="79" cy="24" r="6" fill="#7dd3fc"/>
      <circle cx="51" cy="52" r="6" fill="#2dd4bf"/><circle cx="79" cy="52" r="6" fill="#fde047"/>
      <polygon points="65,24 72,38 65,52 58,38" fill="#ffffff"/>
    `),
    aes_r_starfall: wrap('aes_r_starfall','#081533','#030814','#38bdf8',65,38,`
      <path d="M22 64 L54 10 M52 68 L84 8 M84 62 L116 12 M10 42 L32 8" stroke="#38bdf8" stroke-width="4.2" stroke-linecap="round"/>
      <circle cx="22" cy="60" r="6" fill="#fef08a"/><circle cx="52" cy="64" r="7" fill="#fde047"/>
      <circle cx="84" cy="58" r="6" fill="#bae6fd"/><circle cx="10" cy="40" r="4" fill="#e0f2fe"/>
    `),
    aes_r_archmage: wrap('aes_r_archmage','#0a2647','#040d1c','#fde047',65,38,`
      <circle cx="24" cy="22" r="11" fill="none" stroke="#38bdf8" stroke-width="2"/><circle cx="106" cy="22" r="11" fill="none" stroke="#38bdf8" stroke-width="2"/>
      <circle cx="24" cy="56" r="11" fill="none" stroke="#7dd3fc" stroke-width="2"/><circle cx="106" cy="56" r="11" fill="none" stroke="#7dd3fc" stroke-width="2"/>
      <circle cx="65" cy="38" r="28" fill="none" stroke="#fde047" stroke-width="2" stroke-dasharray="5 3"/>
      ${aesMask(65,38,1.02)}
    `),

    // ==================== 無色卡（7 張獨立中立奇幻插畫） ====================
    uni_c_sig: wrap('uni_c_sig','#1f2937','#0b111b','#fde047',65,38,`
      <circle cx="65" cy="38" r="28" fill="#334155" stroke="#e2e8f0" stroke-width="3"/>
      <circle cx="65" cy="38" r="20" fill="none" stroke="#94a3b8" stroke-width="1.8" stroke-dasharray="5 3"/>
      <circle cx="65" cy="38" r="11" fill="#b45309" stroke="#fde047" stroke-width="2"/>
      <polygon points="65,30 70,38 65,46 60,38" fill="#fef08a"/>
    `),
    uni_c_pad: wrap('uni_c_pad','#1e242c','#0c0f14','#cbd5e1',65,38,`
      <path d="M24 22 Q44 12 65 22 Q86 12 106 22 V52 Q86 64 65 56 Q44 64 24 52 Z" fill="#475569" stroke="#e2e8f0" stroke-width="2.4"/>
      <path d="M36 32 Q50 42 65 32 Q80 42 94 32 M36 46 Q50 54 65 46 Q80 54 94 46" stroke="#fde047" stroke-width="2" fill="none"/>
    `),
    uni_u_sha: wrap('uni_u_sha','#1e2230','#0c0e17','#fef08a',65,34,`
      <polygon points="46,0 84,0 104,76 26,76" fill="#fef08a" opacity="0.28"/>
      <polygon points="56,0 74,0 86,76 44,76" fill="#fef9c3" opacity="0.58"/>
      <polygon points="65,12 72,30 92,38 72,46 65,64 58,46 38,38 58,30" fill="#ffffff" stroke="#fde047" stroke-width="1.6"/>
    `),
    uni_u_dh: wrap('uni_u_dh','#0f2636','#0a1220','#fde047',65,40,`
      <path d="M26 70 Q44 36 65 18 Q86 36 104 70" fill="none" stroke="#38bdf8" stroke-width="4" stroke-linecap="round"/>
      <path d="M40 70 Q54 44 65 28 Q76 44 90 70" fill="none" stroke="#fde047" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="65" cy="36" r="13" fill="#0ea5e9" stroke="#fef08a" stroke-width="2.4"/>
      <circle cx="65" cy="36" r="5" fill="#ffffff"/>
    `),
    uni_u_rc4: wrap('uni_u_rc4','#241a0d','#110b09','#fde047',65,38,`
      <path d="M44 12 H86 L68 38 L86 64 H44 L62 38 Z" fill="rgba(250,204,21,0.18)" stroke="#cbd5e1" stroke-width="2.2"/>
      <polygon points="74,4 44,40 62,40 54,72 90,32 70,32" fill="#fde047" stroke="#f59e0b" stroke-width="2"/>
      <rect x="94" y="20" width="16" height="4" fill="#ef4444"/><rect x="18" y="50" width="18" height="4" fill="#64748b"/>
    `),
    uni_r_rsa: wrap('uni_r_rsa','#26181c','#110a0d','#fbbf24',65,38,`
      <path d="M20 62 L62 36" stroke="#92400e" stroke-width="7.5" stroke-linecap="round"/>
      <polygon points="52,10 100,22 90,54 42,42" fill="#94a3b8" stroke="#fef08a" stroke-width="2.4"/>
      <path d="M64 22 L78 26 M60 32 L76 36" stroke="#fbbf24" stroke-width="2.2"/>
      <path d="M90 54 L112 64 M98 40 L120 38 M80 58 L92 70" stroke="#f97316" stroke-width="3" stroke-linecap="round"/>
    `),
    uni_r_otp: wrap('uni_r_otp','#2b170e','#120908','#ef4444',65,38,`
      <rect x="28" y="16" width="74" height="44" rx="4" fill="#e7d7b8" stroke="#92400e" stroke-width="2.4"/>
      <rect x="22" y="12" width="12" height="52" rx="4" fill="#b45309" stroke="#fef3c7" stroke-width="1.6"/>
      <rect x="96" y="12" width="12" height="52" rx="4" fill="#b45309" stroke="#fef3c7" stroke-width="1.6"/>
      <path d="M44 28 H86 M44 38 H82 M44 48 H70" stroke="#78350f" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="82" cy="48" r="7" fill="#dc2626" stroke="#fde047" stroke-width="1.6"/>
      <path d="M46 14 Q65 2 84 14" stroke="#f97316" stroke-width="3" fill="none"/>
    `),
    uni_c_dart: wrap('uni_c_dart','#1f232c','#0b0e14','#fb923c',78,36,`
      <path d="M12 56 L78 24" stroke="#fb923c" stroke-width="3.2" stroke-dasharray="6 4" opacity="0.82"/>
      <polygon points="108,14 68,28 74,40" fill="#e2e8f0" stroke="#fef08a" stroke-width="1.8"/>
      <path d="M56 36 L68 28 L74 40 L60 44 Z" fill="#94a3b8"/>
      <circle cx="98" cy="20" r="14" fill="none" stroke="#f97316" stroke-width="2" stroke-dasharray="4 3"/>
      <path d="M98 10 L114 26 M112 10 L96 28" stroke="#fde047" stroke-width="2.2" stroke-linecap="round"/>
    `),
    uni_c_bandage: wrap('uni_c_bandage','#0f2922','#071410','#4ade80',65,38,`
      <rect x="24" y="24" width="82" height="28" rx="8" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2.2" transform="rotate(-14 65 38)"/>
      <rect x="24" y="24" width="82" height="28" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2.2" transform="rotate(14 65 38)"/>
      <rect x="60" y="22" width="10" height="32" rx="2.5" fill="#22c55e" stroke="#dcfce7" stroke-width="1.2"/>
      <rect x="49" y="33" width="32" height="10" rx="2.5" fill="#22c55e" stroke="#dcfce7" stroke-width="1.2"/>
      <circle cx="30" cy="18" r="3" fill="#86efac"/><circle cx="102" cy="18" r="2.5" fill="#4ade80"/><circle cx="96" cy="60" r="3.2" fill="#86efac"/>
    `),
    uni_u_panacea: wrap('uni_u_panacea','#29200e','#120d06','#fde047',65,40,`
      <circle cx="65" cy="40" r="28" fill="none" stroke="#f59e0b" stroke-width="2.4" stroke-dasharray="7 4"/>
      <rect x="57" y="10" width="16" height="7" rx="2" fill="#b45309" stroke="#fef08a" stroke-width="1.4"/>
      <path d="M59 17 H71 V26 L86 52 C88 57 84 63 78 63 H52 C46 63 42 57 44 52 L59 26 Z" fill="#1e293b" stroke="#fde047" stroke-width="2.2"/>
      <path d="M51 44 H79 L83 53 C84 56 81 59 77 59 H53 C49 59 46 56 47 53 Z" fill="#facc15"/>
      <polygon points="65,31 69,38 65,45 61,38" fill="#fef9c3"/>
    `),
    uni_u_mind_blast: wrap('uni_u_mind_blast','#1a1438','#0a0818','#38bdf8',65,38,`
      <rect x="14" y="16" width="22" height="32" rx="3" fill="#1e293b" stroke="#94a3b8" stroke-width="1.6" transform="rotate(-16 25 32)"/>
      <rect x="24" y="20" width="22" height="32" rx="3" fill="#334155" stroke="#cbd5e1" stroke-width="1.6" transform="rotate(-6 35 36)"/>
      <path d="M46 38 Q72 16 118 38 Q72 60 46 38 Z" fill="rgba(56,189,248,0.22)" stroke="#38bdf8" stroke-width="2.2"/>
      <line x1="48" y1="38" x2="118" y2="38" stroke="#e0f2fe" stroke-width="5" stroke-linecap="round"/>
      <circle cx="64" cy="38" r="10" fill="#7c3aed" stroke="#7dd3fc" stroke-width="2.2"/>
      <circle cx="64" cy="38" r="4" fill="#ffffff"/>
    `),
    uni_r_apotheosis: wrap('uni_r_apotheosis','#33220a','#140d04','#fef08a',65,36,`
      <polygon points="24,64 106,64 94,48 36,48" fill="#475569" stroke="#fde047" stroke-width="2"/>
      <path d="M22 44 H108 L96 54 H34 Z" fill="#64748b" stroke="#fef08a" stroke-width="2"/>
      <path d="M46 36 L65 10 L84 36" fill="none" stroke="#fde047" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M65 14 V44 M54 27 H76" stroke="#ffffff" stroke-width="3.4" stroke-linecap="round"/>
      <circle cx="34" cy="24" r="3" fill="#fef08a"/><circle cx="96" cy="22" r="3.5" fill="#facc15"/><circle cx="88" cy="34" r="2.5" fill="#ffffff"/>
    `),
    uni_r_phantom_cloak: wrap('uni_r_phantom_cloak','#1b1630','#090812','#cbd5e1',65,38,`
      <path d="M65 10 C44 10 34 26 30 66 Q48 56 65 66 Q82 56 100 66 C96 26 86 10 65 10 Z" fill="rgba(148,163,184,0.34)" stroke="#e2e8f0" stroke-width="2.2"/>
      <path d="M65 16 C54 16 48 26 48 38 C56 42 74 42 82 38 C82 26 76 16 65 16 Z" fill="#0f172a" stroke="#a855f7" stroke-width="1.8"/>
      <circle cx="59" cy="28" r="2.6" fill="#38bdf8"/><circle cx="71" cy="28" r="2.6" fill="#38bdf8"/>
      <path d="M24 44 Q42 36 52 46 M78 46 Q90 36 108 44" stroke="#c084fc" stroke-width="2" fill="none" opacity="0.72"/>
    `),

    // ==================== 事件專屬卡（4 張專屬插畫） ====================
    evc_apparition: wrap('evc_apparition','#1d1333','#090612','#f0abfc',65,36,`
      <circle cx="65" cy="36" r="26" fill="rgba(232,121,249,0.16)" stroke="#e879f9" stroke-width="1.8" stroke-dasharray="5 4"/>
      <path d="M65 12 C48 12 40 26 38 60 Q50 50 65 60 Q80 50 92 60 C90 26 82 12 65 12 Z" fill="rgba(241,245,249,0.28)" stroke="#f8fafc" stroke-width="2.2"/>
      <circle cx="58" cy="30" r="3" fill="#fef08a"/><circle cx="72" cy="30" r="3" fill="#fef08a"/>
      <path d="M58 42 Q65 46 72 42" stroke="#f0abfc" stroke-width="2" fill="none" stroke-linecap="round"/>
    `),
    evc_bite: wrap('evc_bite','#2e0a12','#120407','#f87171',65,38,`
      <path d="M24 22 Q65 6 106 22 L96 34 L86 24 L76 38 L65 24 L54 38 L44 24 L34 34 Z" fill="#fef2f2" stroke="#ef4444" stroke-width="2"/>
      <path d="M24 54 Q65 70 106 54 L96 42 L86 52 L76 38 L65 52 L54 38 L44 52 L34 42 Z" fill="#fef2f2" stroke="#ef4444" stroke-width="2"/>
      <circle cx="65" cy="38" r="7" fill="#dc2626" opacity="0.85"/>
    `),
    evc_jax: wrap('evc_jax','#2a1606','#120904','#fbbf24',65,38,`
      <g transform="rotate(-24 65 38)">
        <rect x="44" y="28" width="46" height="20" rx="5" fill="#1e293b" stroke="#fbbf24" stroke-width="2.2"/>
        <rect x="48" y="32" width="28" height="12" rx="2" fill="#f97316"/>
        <line x1="90" y1="38" x2="110" y2="38" stroke="#e2e8f0" stroke-width="3" stroke-linecap="round"/>
        <rect x="34" y="34" width="10" height="8" rx="1.5" fill="#94a3b8"/>
        <line x1="26" y1="38" x2="34" y2="38" stroke="#cbd5e1" stroke-width="3"/>
      </g>
      <path d="M26 22 L38 14 M94 58 L108 50" stroke="#fde047" stroke-width="2.4" stroke-linecap="round"/>
    `),
    evc_ritual_dagger: wrap('evc_ritual_dagger','#220c2b','#0d0512','#e879f9',65,38,`
      <path d="M28 60 L54 34 L98 12 L76 46 L50 56 Z" fill="#f8fafc" stroke="#c084fc" stroke-width="2.2"/>
      <path d="M54 34 L98 12 L68 42 Z" fill="#a855f7" opacity="0.55"/>
      <path d="M40 42 L58 60" stroke="#facc15" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="34" y1="62" x2="48" y2="48" stroke="#7f1d1d" stroke-width="6" stroke-linecap="round"/>
      <circle cx="98" cy="12" r="4" fill="#fef08a"/>
    `),

    // ==================== 狀態牌（3 張獨立異常插畫） ====================
    st_corrupt: wrap('st_corrupt','#240a0d','#100507','#ef4444',65,38,`
      <rect x="34" y="18" width="62" height="40" rx="4" fill="#1e293b" stroke="#f87171" stroke-width="2.2"/>
      <path d="M34 18 L65 40 L96 18" fill="none" stroke="#fca5a5" stroke-width="2"/>
      <path d="M58 14 L52 38 L70 36 L60 64" fill="none" stroke="#ef4444" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="65" cy="38" r="6" fill="#fde047" opacity="0.85"/>
    `),
    st_wep: wrap('st_wep','#1a1d24','#0c0e12','#94a3b8',65,38,`
      <path d="M10 38 L26 24 L36 52 L50 18 L62 56 L78 22 L92 50 L104 30 L120 38" fill="none" stroke="#94a3b8" stroke-width="3.2" stroke-linejoin="round"/>
      <path d="M22 20 H54 M76 54 H108" stroke="#64748b" stroke-width="4" opacity="0.6"/>
      <rect x="55" y="34" width="20" height="16" rx="2.5" fill="#334155" stroke="#cbd5e1" stroke-width="1.8"/>
      <path d="M59 34 V28 A6 6 0 0 1 70 26" fill="none" stroke="#f87171" stroke-width="2.2"/>
    `),
    st_daze: wrap('st_daze','#1c1029','#0c0714','#c084fc',65,38,`
      <path d="M65 38 C65 30 75 30 75 38 C75 49 53 49 53 38 C53 22 85 22 85 38 C85 58 43 58 43 38 C43 14 95 14 95 38" fill="none" stroke="#c084fc" stroke-width="3" stroke-linecap="round"/>
      <circle cx="65" cy="38" r="4.5" fill="#f0abfc"/>
      <circle cx="24" cy="22" r="2.5" fill="#d8b4fe" opacity="0.7"/><circle cx="106" cy="54" r="2.5" fill="#d8b4fe" opacity="0.7"/>
    `),

    // ==================== 詛咒牌 ====================
    curse_echo: wrap('curse_echo','#310b26','#100513','#f472b6',65,38,`
      <path d="M18 38 H112 M27 25 H104 M27 51 H104" stroke="#9d174d" stroke-width="2"/>
      <path d="M43 26 L65 14 L87 26 V50 L65 62 L43 50 Z M53 31 L65 24 L77 31 V45 L65 52 L53 45 Z" fill="none" stroke="#f9a8d4" stroke-width="2.5"/>
      <circle cx="65" cy="38" r="4" fill="#fdf2f8"/>
    `),
    curse_latency: wrap('curse_latency','#290d30','#100514','#c084fc',65,38,`
      <path d="M37 15 H93 M37 61 H93 M45 15 Q45 29 65 38 Q85 46 85 61 M85 15 Q85 29 65 38 Q45 46 45 61" fill="none" stroke="#e9d5ff" stroke-width="3" stroke-linecap="round"/>
      <path d="M52 56 L65 42 L78 56 Z" fill="#c084fc"/><path d="M15 38 H34 M96 38 H115" stroke="#a855f7" stroke-dasharray="3 3"/>
    `),
    curse_heat: wrap('curse_heat','#3e0e0d','#180603','#fb923c',65,38,`
      <path d="M39 53 Q27 42 44 30 L43 41 Q57 31 61 10 Q75 22 74 35 L88 26 Q103 48 84 62 Q61 73 39 53Z" fill="#be123c" stroke="#fdba74" stroke-width="2.5"/>
      <path d="M55 57 Q46 49 65 35 Q66 46 78 49 Q70 65 55 57Z" fill="#fde68a"/>
    `),
    curse_malformed: wrap('curse_malformed','#230d2a','#100616','#a78bfa',65,38,`
      <path d="M25 23 H51 L57 32 M25 37 H44 M25 51 H56 L68 38 M74 24 H104 M81 37 H104 M73 51 H104" fill="none" stroke="#c4b5fd" stroke-width="4" stroke-linecap="round"/>
      <path d="M68 17 L59 32 L70 33 L62 48 L73 46 L67 62" fill="none" stroke="#f87171" stroke-width="3"/>
    `),
    curse_deadlock: wrap('curse_deadlock','#400f1e','#18050d','#fb7185',65,38,`
      <path d="M38 45 V26 A13 13 0 0 1 64 26 V40 M64 38 V29 A13 13 0 0 1 90 29 V49" fill="none" stroke="#fda4af" stroke-width="4"/>
      <rect x="32" y="38" width="38" height="21" rx="4" fill="#881337" stroke="#fda4af" stroke-width="2"/>
      <rect x="64" y="43" width="34" height="20" rx="4" fill="#4c0519" stroke="#fda4af" stroke-width="2"/>
      <path d="M50 46 V51 M80 50 V56" stroke="#fff1f2" stroke-width="3"/>
    `),
    curse_integrity: wrap('curse_integrity','#360d1c','#160811','#fb7185',65,38,`
      <path d="M41 20 L65 12 L89 20 V41 L78 54 L65 64 L52 54 L41 41 Z" fill="#4c0519" stroke="#fecdd3" stroke-width="2.5"/>
      <path d="M69 17 L57 31 L70 36 L60 47 L68 59" fill="none" stroke="#fb7185" stroke-width="3.5"/><path d="M24 47 L33 41 M106 28 L97 33" stroke="#fda4af" stroke-width="2.5"/>
    `),
    curse_residual: wrap('curse_residual','#351325','#100512','#f472b6',65,38,`
      <path d="M29 52 L65 66 L102 52 M29 41 L65 55 L102 41 M29 30 L65 44 L102 30 L65 16Z" fill="none" stroke="#f9a8d4" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M56 30 H74 M65 23 V37" stroke="#f43f5e" stroke-width="3"/>
    `),
    curse_payload: wrap('curse_payload','#32111e','#12060c','#fb7185',65,38,`
      <rect x="38" y="20" width="54" height="37" rx="4" fill="#4c0519" stroke="#fda4af" stroke-width="2.5"/>
      <path d="M49 20 L65 34 L81 20 M54 42 L76 54 M76 42 L54 54" fill="none" stroke="#fb7185" stroke-width="3"/>
    `),
    cur_ascenders_bane: wrap('cur_ascenders_bane','#2a0618','#0c030a','#e11d48',65,38,`
      <path d="M12 18 L118 58 M118 18 L12 58" stroke="#881337" stroke-width="4" stroke-dasharray="7 5" opacity="0.75"/>
      <polygon points="65,6 88,38 65,70 42,38" fill="#1f0714" stroke="#fb7185" stroke-width="2.4"/>
      <path d="M65 14 L73 36 L65 62 L57 36 Z" fill="#be123c" opacity="0.88"/>
      <circle cx="65" cy="38" r="8" fill="#09050b" stroke="#fda4af" stroke-width="2"/>
      <circle cx="65" cy="38" r="3" fill="#fde047"/>
      <path d="M26 38 A10 6 0 1 1 40 38 M90 38 A10 6 0 1 1 104 38" fill="none" stroke="#cbd5e1" stroke-width="2.2" opacity="0.8"/>
    `)
  };
  _cardArtBaseMap = m;
  const res = m[art] || m.des_strike;
  _cardArtSvgCache.set(art, res);
  return res;
}

// ==================== 手繪暗黑尖塔地城背景 SVG ====================
function getDungeonSceneSVG() {
  return `<svg class="dungeon-bg-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="dgSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#191518"/><stop offset="50%" stop-color="#292023"/><stop offset="100%" stop-color="#171312"/>
      </linearGradient>
      <linearGradient id="dgWall" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#36261e"/><stop offset="55%" stop-color="#251a15"/><stop offset="100%" stop-color="#140f0c"/>
      </linearGradient>
      <linearGradient id="dgFloor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#343830"/><stop offset="48%" stop-color="#232620"/><stop offset="100%" stop-color="#121411"/>
      </linearGradient>
      <radialGradient id="dgTorch" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="rgba(235,146,66,0.44)"/><stop offset="46%" stop-color="rgba(186,104,28,0.16)"/><stop offset="100%" stop-color="rgba(0,0,0,0)"/>
      </radialGradient>
      <linearGradient id="dgMono" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#453e38"/><stop offset="48%" stop-color="#2b2622"/><stop offset="100%" stop-color="#151210"/>
      </linearGradient>
    </defs>
    <!-- 遠景紫暮高塔裂隙 -->
    <rect width="1600" height="630" fill="url(#dgSky)"/>
    <!-- 遠方廢墟拱柱 -->
    <g fill="#1c111e" opacity="0.88">
      <rect x="210" y="60" width="95" height="560"/><rect x="470" y="90" width="82" height="530"/>
      <rect x="1050" y="80" width="88" height="540"/><rect x="1310" y="55" width="98" height="565"/>
      <path d="M305 180 Q388 110 470 180 V240 Q388 180 305 240 Z"/>
      <path d="M1138 175 Q1224 105 1310 175 V235 Q1224 175 1138 235 Z"/>
    </g>
    <!-- 中景殘破磚石牆面 -->
    <path d="M0 0 H255 L270 120 L235 280 L250 615 H0 Z" fill="url(#dgWall)"/>
    <path d="M1600 0 H1340 L1320 140 L1358 310 L1342 615 H1600 Z" fill="url(#dgWall)"/>
    <path d="M540 165 H1065 L1080 330 L1055 615 H535 L525 340 Z" fill="#2d1611"/>
    <!-- 磚塊接縫紋理 -->
    <g stroke="rgba(12,6,6,0.58)" stroke-width="3" fill="none">
      <path d="M0 110 H250 M0 205 H238 M0 300 H245 M0 400 H245 M0 500 H248"/>
      <path d="M1345 115 H1600 M1332 215 H1600 M1352 315 H1600 M1346 415 H1600 M1344 515 H1600"/>
      <path d="M532 250 H1072 M530 340 H1070 M532 430 H1060 M535 520 H1058"/>
      <path d="M95 110 V205 M175 205 V300 M115 300 V400 M185 400 V500 M1420 115 V215 M1505 215 V315 M1440 315 V415"/>
      <path d="M640 165 V250 M790 165 V250 M930 165 V250 M710 250 V340 M870 250 V340 M620 340 V430 M960 340 V430"/>
    </g>
    <!-- 中央暗紫石碑（致敬原版地城標誌） -->
    <polygon points="800,195 876,275 884,615 718,615 724,275" fill="url(#dgMono)" stroke="#140f1a" stroke-width="5"/>
    <polygon points="800,195 876,275 860,615 800,615" fill="rgba(0,0,0,0.3)"/>
    <path d="M775 340 L800 315 L825 340 L800 365 Z" fill="none" stroke="rgba(212,173,82,0.28)" stroke-width="3"/>
    <!-- 懸掛鐵鍊 -->
    <g stroke="#292524" stroke-width="5" stroke-dasharray="14 8" opacity="0.85">
      <line x1="145" y1="0" x2="145" y2="275"/><line x1="1455" y1="0" x2="1455" y2="240"/>
    </g>
    <!-- 兩側火把與暖橘光暈 -->
    <circle cx="388" cy="340" r="240" fill="url(#dgTorch)"/>
    <circle cx="1220" cy="330" r="230" fill="url(#dgTorch)"/>
    <g transform="translate(382,315)">
      <rect x="2" y="20" width="10" height="36" rx="2" fill="#44403c" stroke="#1c1917" stroke-width="2"/>
      <path d="M7 -4 C15 6 16 18 7 24 C-2 18 -1 6 7 -4 Z" fill="#f97316"/>
      <path d="M7 5 C11 11 11 18 7 22 C3 18 3 11 7 5 Z" fill="#fef08a"/>
    </g>
    <g transform="translate(1214,305)">
      <rect x="2" y="20" width="10" height="36" rx="2" fill="#44403c" stroke="#1c1917" stroke-width="2"/>
      <path d="M7 -4 C15 6 16 18 7 24 C-2 18 -1 6 7 -4 Z" fill="#f97316"/>
      <path d="M7 5 C11 11 11 18 7 22 C3 18 3 11 7 5 Z" fill="#fef08a"/>
    </g>
    <!-- 透視古石板地面 -->
    <rect x="0" y="605" width="1600" height="295" fill="url(#dgFloor)"/>
    <line x1="0" y1="607" x2="1600" y2="607" stroke="#0d100d" stroke-width="6"/>
    <g stroke="rgba(8,10,8,0.52)" stroke-width="3" fill="none">
      <path d="M0 662 H1600 M0 730 H1600 M0 812 H1600"/>
      <path d="M180 607 L110 900 M410 607 L355 900 M635 607 L610 900 M855 607 L865 900 M1085 607 L1135 900 M1335 607 L1410 900"/>
      <path d="M295 662 L272 730 M520 730 L505 812 M748 662 L746 730 M980 730 L998 812 M1215 662 L1242 730"/>
    </g>
    <!-- 前景裂石與微塵光點 -->
    <g fill="#d8a84e" opacity="0.38">
      <circle cx="340" cy="240" r="2.2"/><circle cx="430" cy="285" r="1.8"/><circle cx="1180" cy="255" r="2.2"/><circle cx="1265" cy="295" r="1.6"/>
      <circle cx="760" cy="290" r="1.6" fill="#c9b48a"/><circle cx="842" cy="365" r="1.8" fill="#c9b48a"/>
    </g>
  </svg>`;
}

// ==================== 手繪「人類之都」暮色城邦背景 SVG（延續遊戲原版幾何向量風格） ====================
function getHumanCitySceneSVG(sfx = '0') {
  const id = name => `hc_${name}_${sfx}`;
  return `<svg class="dungeon-bg-svg-hc" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="${id('Sky')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#111524"/>
        <stop offset="52%" stop-color="#221e30"/>
        <stop offset="86%" stop-color="#3c2a32"/>
        <stop offset="100%" stop-color="#261b21"/>
      </linearGradient>
      <radialGradient id="${id('MoonHalo')}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="rgba(250,232,188,0.34)"/>
        <stop offset="48%" stop-color="rgba(180,162,216,0.11)"/>
        <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
      </radialGradient>
      <linearGradient id="${id('Tower')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#3e3647"/>
        <stop offset="52%" stop-color="#292330"/>
        <stop offset="100%" stop-color="#15121a"/>
      </linearGradient>
      <linearGradient id="${id('Wall')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#352a29"/>
        <stop offset="58%" stop-color="#251d1c"/>
        <stop offset="100%" stop-color="#141010"/>
      </linearGradient>
      <linearGradient id="${id('Roof')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#282f44"/>
        <stop offset="100%" stop-color="#141724"/>
      </linearGradient>
      <linearGradient id="${id('Rampart')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#302b38"/>
        <stop offset="100%" stop-color="#191620"/>
      </linearGradient>
      <linearGradient id="${id('Floor')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#363742"/>
        <stop offset="46%" stop-color="#23242d"/>
        <stop offset="100%" stop-color="#121318"/>
      </linearGradient>
      <radialGradient id="${id('ClockGlow')}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fef3c7"/>
        <stop offset="68%" stop-color="#df9e3a"/>
        <stop offset="100%" stop-color="#7c4a15"/>
      </radialGradient>
      <radialGradient id="${id('LampGlow')}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="rgba(251,182,76,0.46)"/>
        <stop offset="45%" stop-color="rgba(217,128,38,0.18)"/>
        <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
      </radialGradient>
      <radialGradient id="${id('FloorGlow')}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="rgba(245,176,72,0.24)"/>
        <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
      </radialGradient>
    </defs>

    <!-- 暮色天際與彎月星塵 -->
    <rect width="1600" height="620" fill="url(#${id('Sky')})"/>
    <circle cx="1164" cy="116" r="144" fill="url(#${id('MoonHalo')})"/>
    <path d="M1178 86 A34 34 0 1 0 1178 146 A25 25 0 1 1 1178 86 Z" fill="#f7e9c6" opacity="0.92"/>
    <g fill="#f6e7c8" opacity="0.5">
      <circle cx="315" cy="74" r="2.2"/><circle cx="448" cy="112" r="1.6"/><circle cx="565" cy="64" r="2"/>
      <circle cx="662" cy="108" r="1.5"/><circle cx="962" cy="72" r="2.1"/><circle cx="1055" cy="128" r="1.6"/>
      <circle cx="1286" cy="86" r="1.8"/><circle cx="1012" cy="182" r="1.4"/><circle cx="496" cy="166" r="1.5"/>
    </g>
    <!-- 幾何薄雲帶 -->
    <g fill="#2d253c" opacity="0.44">
      <path d="M220 182 Q360 154 520 176 Q610 188 700 174 V206 H220 Z"/>
      <path d="M910 162 Q1080 134 1255 158 Q1335 170 1420 152 V190 H910 Z"/>
    </g>

    <!-- 遠景王城剪影（尖塔、箭樓與山牆） -->
    <g fill="#171624" opacity="0.92">
      <polygon points="325,380 358,215 391,380"/>
      <rect x="330" y="375" width="56" height="235"/>
      <polygon points="415,410 465,310 515,410"/>
      <rect x="422" y="405" width="88" height="205"/>
      <polygon points="1082,405 1134,302 1186,405"/>
      <rect x="1090" y="400" width="88" height="210"/>
      <polygon points="1205,372 1240,196 1275,372"/>
      <rect x="1212" y="368" width="56" height="242"/>
      <!-- 遠方城牆垛口 -->
      <path d="M250 470 H272 V454 H296 V470 H322 V454 H346 V470 H540 V610 H250 Z"/>
      <path d="M1060 470 H1252 V454 H1276 V470 H1302 V454 H1328 V470 H1355 V610 H1060 Z"/>
    </g>

    <!-- 中景大教堂側翼與哥德尖窗 -->
    <g>
      <polygon points="500,320 582,215 664,320" fill="#1e1c2a" stroke="#110f18" stroke-width="4"/>
      <rect x="506" y="318" width="152" height="292" fill="#231f2d" stroke="#110f18" stroke-width="4"/>
      <polygon points="936,320 1018,215 1100,320" fill="#1e1c2a" stroke="#110f18" stroke-width="4"/>
      <rect x="942" y="318" width="152" height="292" fill="#231f2d" stroke="#110f18" stroke-width="4"/>
      <!-- 彩繪尖窗微光 -->
      <g fill="#d99a3a" opacity="0.36" stroke="#120f17" stroke-width="3">
        <path d="M558 430 V356 Q582 328 606 356 V430 Z"/>
        <path d="M994 430 V356 Q1018 328 1042 356 V430 Z"/>
      </g>
      <g stroke="#14111a" stroke-width="2.4" opacity="0.72">
        <line x1="582" y1="336" x2="582" y2="430"/><line x1="558" y1="385" x2="606" y2="385"/>
        <line x1="1018" y1="336" x2="1018" y2="430"/><line x1="994" y1="385" x2="1042" y2="385"/>
      </g>
    </g>

    <!-- 廣場中景石造拱廊（分隔遠景並襯托戰鬥角色） -->
    <g>
      <rect x="245" y="438" width="1110" height="172" fill="url(#${id('Rampart')})" stroke="#110f17" stroke-width="4"/>
      <rect x="240" y="428" width="1120" height="16" fill="#3a3342" stroke="#110f17" stroke-width="3"/>
      <!-- 六座哥德拱門陰影 -->
      <g fill="#121018" stroke="#1c1824" stroke-width="3">
        <path d="M292 608 V502 Q334 456 376 502 V608 Z"/>
        <path d="M412 608 V502 Q454 456 496 502 V608 Z"/>
        <path d="M532 608 V502 Q574 456 616 502 V608 Z"/>
        <path d="M984 608 V502 Q1026 456 1068 502 V608 Z"/>
        <path d="M1104 608 V502 Q1146 456 1188 502 V608 Z"/>
        <path d="M1224 608 V502 Q1266 456 1308 502 V608 Z"/>
      </g>
    </g>

    <!-- 中央地標：王城大鐘樓（呼應密文迴廊中央石碑構圖） -->
    <g>
      <!-- 尖頂與避雷針 -->
      <line x1="800" y1="24" x2="800" y2="76" stroke="#c8a962" stroke-width="4"/>
      <line x1="788" y1="42" x2="812" y2="42" stroke="#c8a962" stroke-width="3"/>
      <polygon points="800,66 868,164 732,164" fill="url(#${id('Roof')})" stroke="#110f17" stroke-width="4"/>
      <polygon points="800,66 868,164 800,164" fill="rgba(0,0,0,0.28)"/>
      <!-- 塔身與陰影面 -->
      <rect x="716" y="164" width="168" height="444" fill="url(#${id('Tower')})" stroke="#110f17" stroke-width="5"/>
      <rect x="800" y="164" width="84" height="444" fill="rgba(0,0,0,0.24)"/>
      <!-- 鐘樓簷飾與磚石縫線 -->
      <rect x="704" y="158" width="192" height="14" rx="2" fill="#463e4e" stroke="#110f17" stroke-width="3"/>
      <rect x="708" y="346" width="184" height="12" rx="2" fill="#3f3747" stroke="#110f17" stroke-width="3"/>
      <g stroke="rgba(12,10,16,0.52)" stroke-width="2.5" fill="none">
        <path d="M718 220 H882 M718 292 H882 M718 412 H882 M718 476 H882 M718 542 H882"/>
        <path d="M760 358 V412 M840 358 V412 M742 412 V476 M858 412 V476"/>
      </g>
      <!-- 發光王城大鐘面 -->
      <circle cx="800" cy="254" r="56" fill="#2c241d" stroke="#b9934c" stroke-width="5"/>
      <circle cx="800" cy="254" r="48" fill="url(#${id('ClockGlow')})" opacity="0.9" stroke="#1c1612" stroke-width="2.5"/>
      <g stroke="#291c10" stroke-width="3" stroke-linecap="round">
        <line x1="800" y1="212" x2="800" y2="222"/><line x1="800" y1="286" x2="800" y2="296"/>
        <line x1="758" y1="254" x2="768" y2="254"/><line x1="832" y1="254" x2="842" y2="254"/>
        <line x1="771" y1="225" x2="777" y2="231"/><line x1="829" y1="225" x2="823" y2="231"/>
        <line x1="771" y1="283" x2="777" y2="277"/><line x1="829" y1="283" x2="823" y2="277"/>
        <!-- 指針（近午夜 11:55） -->
        <line x1="800" y1="254" x2="791" y2="224" stroke-width="4.5"/>
        <line x1="800" y1="254" x2="800" y2="218" stroke-width="3"/>
      </g>
      <circle cx="800" cy="254" r="5" fill="#1e150c"/>
      <!-- 鐘樓下層城門拱洞與鐵柵 -->
      <path d="M754 608 V482 Q800 434 846 482 V608 Z" fill="#100e14" stroke="#1d1823" stroke-width="4"/>
      <g stroke="#342f3d" stroke-width="3">
        <line x1="774" y1="466" x2="774" y2="608"/><line x1="800" y1="456" x2="800" y2="608"/><line x1="826" y1="466" x2="826" y2="608"/>
        <line x1="756" y1="518" x2="844" y2="518"/><line x1="756" y1="564" x2="844" y2="564"/>
      </g>
      <!-- 城門上方密碼菱紋 -->
      <path d="M780 392 L800 374 L820 392 L800 410 Z" fill="none" stroke="rgba(216,178,94,0.48)" stroke-width="3"/>
    </g>

    <!-- 左右前景：中世紀木構商會屋舍（與密文迴廊左右石牆同樣的視覺框景） -->
    <g>
      <!-- 左側屋舍 -->
      <polygon points="0,42 292,162 262,190 0,98" fill="url(#${id('Roof')})" stroke="#0f0e14" stroke-width="4"/>
      <path d="M0 98 H258 L248 610 H0 Z" fill="url(#${id('Wall')})" stroke="#0f0e14" stroke-width="4"/>
      <g stroke="#130f10" stroke-width="5" fill="none">
        <line x1="0" y1="242" x2="255" y2="242"/><line x1="0" y1="392" x2="252" y2="392"/><line x1="0" y1="504" x2="249" y2="504"/>
        <line x1="122" y1="98" x2="122" y2="392"/><line x1="234" y1="152" x2="234" y2="610"/>
        <line x1="122" y1="242" x2="234" y2="392"/><line x1="122" y1="392" x2="234" y2="242"/>
      </g>
      <!-- 左側暖光格子窗 -->
      <g>
        <rect x="44" y="156" width="52" height="64" rx="3" fill="#d97706" opacity="0.68" stroke="#130f10" stroke-width="4"/>
        <rect x="44" y="282" width="54" height="72" rx="3" fill="#f59e0b" opacity="0.72" stroke="#130f10" stroke-width="4"/>
        <rect x="150" y="282" width="52" height="64" rx="3" fill="#b45309" opacity="0.56" stroke="#130f10" stroke-width="4"/>
        <g stroke="#1a1412" stroke-width="3">
          <line x1="70" y1="156" x2="70" y2="220"/><line x1="44" y1="188" x2="96" y2="188"/>
          <line x1="71" y1="282" x2="71" y2="354"/><line x1="44" y1="318" x2="98" y2="318"/>
          <line x1="176" y1="282" x2="176" y2="346"/><line x1="150" y1="314" x2="202" y2="314"/>
        </g>
      </g>
      <!-- 左側城邦旗幟 -->
      <path d="M214 398 H258 V492 L236 474 L214 492 Z" fill="#6d1d2c" stroke="#d4a84f" stroke-width="3"/>
      <polygon points="236,422 246,438 236,454 226,438" fill="#e6be6a"/>

      <!-- 右側屋舍 -->
      <polygon points="1600,42 1308,162 1338,190 1600,98" fill="url(#${id('Roof')})" stroke="#0f0e14" stroke-width="4"/>
      <path d="M1600 98 H1342 L1352 610 H1600 Z" fill="url(#${id('Wall')})" stroke="#0f0e14" stroke-width="4"/>
      <g stroke="#130f10" stroke-width="5" fill="none">
        <line x1="1345" y1="242" x2="1600" y2="242"/><line x1="1348" y1="392" x2="1600" y2="392"/><line x1="1351" y1="504" x2="1600" y2="504"/>
        <line x1="1478" y1="98" x2="1478" y2="392"/><line x1="1366" y1="152" x2="1366" y2="610"/>
        <line x1="1478" y1="242" x2="1366" y2="392"/><line x1="1478" y1="392" x2="1366" y2="242"/>
      </g>
      <!-- 右側暖光格子窗 -->
      <g>
        <rect x="1504" y="156" width="52" height="64" rx="3" fill="#d97706" opacity="0.68" stroke="#130f10" stroke-width="4"/>
        <rect x="1502" y="282" width="54" height="72" rx="3" fill="#f59e0b" opacity="0.72" stroke="#130f10" stroke-width="4"/>
        <rect x="1398" y="282" width="52" height="64" rx="3" fill="#b45309" opacity="0.56" stroke="#130f10" stroke-width="4"/>
        <g stroke="#1a1412" stroke-width="3">
          <line x1="1530" y1="156" x2="1530" y2="220"/><line x1="1504" y1="188" x2="1556" y2="188"/>
          <line x1="1529" y1="282" x2="1529" y2="354"/><line x1="1502" y1="318" x2="1556" y2="318"/>
          <line x1="1424" y1="282" x2="1424" y2="346"/><line x1="1398" y1="314" x2="1450" y2="314"/>
        </g>
      </g>
      <!-- 右側城邦旗幟 -->
      <path d="M1342 398 H1386 V492 L1364 474 L1342 492 Z" fill="#6d1d2c" stroke="#d4a84f" stroke-width="3"/>
      <polygon points="1364,422 1374,438 1364,454 1354,438" fill="#e6be6a"/>
    </g>

    <!-- 兩側鍛鐵路燈與暖橘光暈（與原版火把對稱補光） -->
    <circle cx="352" cy="356" r="235" fill="url(#${id('LampGlow')})"/>
    <circle cx="1248" cy="356" r="235" fill="url(#${id('LampGlow')})"/>
    <g transform="translate(342,324)">
      <rect x="6" y="48" width="8" height="236" fill="#27242b" stroke="#0f0e13" stroke-width="2.5"/>
      <rect x="0" y="266" width="20" height="18" rx="2" fill="#322e38" stroke="#0f0e13" stroke-width="2.5"/>
      <polygon points="10,4 22,16 -2,16" fill="#3a3542" stroke="#0f0e13" stroke-width="2"/>
      <polygon points="0,16 20,16 17,44 3,44" fill="#f59e0b" stroke="#1a1410" stroke-width="2.5"/>
      <polygon points="4,20 16,20 14,40 6,40" fill="#fef08a" opacity="0.88"/>
      <rect x="2" y="44" width="16" height="6" fill="#3a3542" stroke="#0f0e13" stroke-width="2"/>
    </g>
    <g transform="translate(1238,324)">
      <rect x="6" y="48" width="8" height="236" fill="#27242b" stroke="#0f0e13" stroke-width="2.5"/>
      <rect x="0" y="266" width="20" height="18" rx="2" fill="#322e38" stroke="#0f0e13" stroke-width="2.5"/>
      <polygon points="10,4 22,16 -2,16" fill="#3a3542" stroke="#0f0e13" stroke-width="2"/>
      <polygon points="0,16 20,16 17,44 3,44" fill="#f59e0b" stroke="#1a1410" stroke-width="2.5"/>
      <polygon points="4,20 16,20 14,40 6,40" fill="#fef08a" opacity="0.88"/>
      <rect x="2" y="44" width="16" height="6" fill="#3a3542" stroke="#0f0e13" stroke-width="2"/>
    </g>

    <!-- 透視城邦石磚廣場地面 -->
    <rect x="0" y="605" width="1600" height="295" fill="url(#${id('Floor')})"/>
    <ellipse cx="352" cy="642" rx="190" ry="38" fill="url(#${id('FloorGlow')})"/>
    <ellipse cx="1248" cy="642" rx="190" ry="38" fill="url(#${id('FloorGlow')})"/>
    <line x1="0" y1="607" x2="1600" y2="607" stroke="#0c0c12" stroke-width="6"/>
    <g stroke="rgba(8,8,14,0.56)" stroke-width="3" fill="none">
      <path d="M0 656 H1600 M0 718 H1600 M0 794 H1600"/>
      <path d="M170 607 L85 900 M395 607 L330 900 M625 607 L592 900 M800 607 L800 900 M975 607 L1008 900 M1205 607 L1270 900 M1430 607 L1515 900"/>
      <path d="M282 656 L254 718 M512 718 L492 794 M712 656 L706 718 M888 656 L894 718 M1088 718 L1108 794 M1318 656 L1346 718"/>
    </g>

    <!-- 飄浮暖金燈火微塵 -->
    <g fill="#eab308" opacity="0.42">
      <circle cx="310" cy="276" r="2.2"/><circle cx="395" cy="312" r="1.8"/><circle cx="1205" cy="284" r="2.2"/><circle cx="1290" cy="318" r="1.7"/>
      <circle cx="728" cy="268" r="1.8" fill="#fde68a"/><circle cx="878" cy="316" r="1.6" fill="#fde68a"/>
    </g>
  </svg>`;
}

// ==================== 手繪「終幕：???」異次元次元裂縫背景 SVG（銜接王條悟出場撕裂動畫） ====================
function getVoidDimensionSceneSVG(sfx = '0') {
  const id = name => `vd_${name}_${sfx}`;
  return `<svg class="dungeon-bg-svg-void" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="${id('Sky')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#06030d"/>
        <stop offset="48%" stop-color="#140724"/>
        <stop offset="86%" stop-color="#220933"/>
        <stop offset="100%" stop-color="#12051d"/>
      </linearGradient>
      <radialGradient id="${id('RiftBloom')}" cx="50%" cy="46%" r="48%">
        <stop offset="0%" stop-color="rgba(255,42,109,0.44)"/>
        <stop offset="36%" stop-color="rgba(0,240,255,0.20)"/>
        <stop offset="72%" stop-color="rgba(88,28,135,0.12)"/>
        <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
      </radialGradient>
      <linearGradient id="${id('RiftCore')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#67e8f9"/>
        <stop offset="42%" stop-color="#fff5f8"/>
        <stop offset="78%" stop-color="#ff2a6d"/>
        <stop offset="100%" stop-color="#a21caf"/>
      </linearGradient>
      <linearGradient id="${id('Shard')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#2b1e3d"/>
        <stop offset="55%" stop-color="#1a1127"/>
        <stop offset="100%" stop-color="#0b0612"/>
      </linearGradient>
      <linearGradient id="${id('Floor')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#1e132e"/>
        <stop offset="48%" stop-color="#120b1e"/>
        <stop offset="100%" stop-color="#06030b"/>
      </linearGradient>
      <radialGradient id="${id('FloorRift')}" cx="50%" cy="15%" r="55%">
        <stop offset="0%" stop-color="rgba(255,42,109,0.34)"/>
        <stop offset="45%" stop-color="rgba(0,240,255,0.14)"/>
        <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
      </radialGradient>
    </defs>

    <!-- 異次元虛空天幕與中央次元光暈 -->
    <rect width="1600" height="620" fill="url(#${id('Sky')})"/>
    <ellipse cx="800" cy="310" rx="640" ry="340" fill="url(#${id('RiftBloom')})"/>

    <!-- 遠景崩解幾何空間網格（錯位雙色線條） -->
    <g fill="none" stroke-width="1.8" opacity="0.22">
      <circle cx="800" cy="300" r="245" stroke="#00f0ff" stroke-dasharray="42 18 14 22"/>
      <circle cx="800" cy="300" r="325" stroke="#ff2a6d" stroke-dasharray="64 26 12 18"/>
      <circle cx="800" cy="300" r="420" stroke="#a855f7" stroke-dasharray="28 34"/>
      <polygon points="800,56 1044,300 800,544 556,300" stroke="#67e8f9" opacity="0.5"/>
      <polygon points="800,96 1004,300 800,504 596,300" stroke="#ff2a6d" opacity="0.45"/>
    </g>

    <!-- 遠方失重漂浮尖塔碎塊（被吸入裂縫的殘破神殿與拱柱） -->
    <g fill="#150d24" stroke="#080410" stroke-width="3.5" opacity="0.92">
      <polygon points="285,155 348,132 372,415 304,432"/>
      <polygon points="435,235 498,218 518,468 456,482"/>
      <polygon points="1102,216 1166,236 1144,480 1084,464"/>
      <polygon points="1248,130 1316,154 1296,430 1228,412"/>
      <!-- 斷裂拱橋懸浮碎片 -->
      <path d="M362 248 Q418 198 462 232 L456 276 Q415 246 368 286 Z"/>
      <path d="M1138 232 Q1185 196 1238 246 L1230 286 Q1185 246 1144 276 Z"/>
    </g>

    <!-- 左右前景：被次元撕裂傾斜的巨型黑曜石柱殘骸（維持原版對稱框景） -->
    <g>
      <path d="M0 0 H248 L216 175 L262 285 L224 440 L254 610 H0 Z" fill="url(#${id('Shard')})" stroke="#08040f" stroke-width="4.5"/>
      <path d="M248 0 L216 175 L262 285 L224 440 L254 610" fill="none" stroke="#00f0ff" stroke-width="2.5" opacity="0.65"/>
      <g stroke="rgba(6,3,12,0.65)" stroke-width="3" fill="none">
        <path d="M0 132 H224 M0 264 H254 M0 398 H232 M0 518 H242"/>
        <path d="M112 132 L102 264 M168 264 L178 398 M96 398 L88 518"/>
      </g>
      <!-- 右側殘骸柱 -->
      <path d="M1600 0 H1352 L1384 175 L1338 285 L1376 440 L1346 610 H1600 Z" fill="url(#${id('Shard')})" stroke="#08040f" stroke-width="4.5"/>
      <path d="M1352 0 L1384 175 L1338 285 L1376 440 L1346 610" fill="none" stroke="#ff2a6d" stroke-width="2.5" opacity="0.7"/>
      <g stroke="rgba(6,3,12,0.65)" stroke-width="3" fill="none">
        <path d="M1376 132 H1600 M1346 264 H1600 M1368 398 H1600 M1358 518 H1600"/>
        <path d="M1488 132 L1498 264 M1432 264 L1422 398 M1504 398 L1512 518"/>
      </g>
    </g>

    <!-- 中央核心：縱貫天地的幾何次元裂縫（與王條悟出場 .wang-rift-crack 鋸齒輪廓完全銜接） -->
    <g>
      <!-- 外層青色色差撕裂影 -->
      <polygon points="782,0 822,68 742,148 844,232 716,320 858,412 746,506 812,608 758,608 706,506 802,412 678,320 792,232 706,148 776,68 752,0" fill="#00f0ff" opacity="0.22"/>
      <!-- 外層洋紅／緋紅撕裂影 -->
      <polygon points="818,0 856,68 784,148 886,232 764,320 906,412 798,506 854,608 800,608 752,506 850,412 728,320 842,232 752,148 824,68 796,0" fill="#ff2a6d" opacity="0.28"/>
      <!-- 裂縫主體（深暗虛空內核＋白青紅高光裂口） -->
      <polygon points="798,0 834,68 764,148 862,232 744,320 878,412 772,506 828,608 782,608 732,506 828,412 706,320 818,232 732,148 802,68 778,0" fill="#090312" stroke="#ff2a6d" stroke-width="3"/>
      <polygon points="800,0 818,68 778,148 838,232 766,320 844,412 782,506 812,608 796,608 766,506 822,412 748,320 812,232 764,148 802,68 790,0" fill="url(#${id('RiftCore')})" opacity="0.88"/>
      <!-- 裂縫旁浮空碎石幾何菱片 -->
      <polygon points="620,164 654,194 624,234 596,196" fill="url(#${id('Shard')})" stroke="#67e8f9" stroke-width="2"/>
      <polygon points="978,158 1010,196 974,232 948,192" fill="url(#${id('Shard')})" stroke="#ff2a6d" stroke-width="2"/>
      <polygon points="564,378 594,404 568,442 544,408" fill="url(#${id('Shard')})" stroke="#67e8f9" stroke-width="2"/>
      <polygon points="1038,374 1064,406 1034,444 1008,408" fill="url(#${id('Shard')})" stroke="#ff2a6d" stroke-width="2"/>
    </g>

    <!-- 漂浮色差故障幾何塊（靜態底層呼應即時 Canvas 雜訊） -->
    <g opacity="0.46">
      <rect x="305" y="182" width="58" height="4" fill="#00f0ff"/>
      <rect x="330" y="190" width="38" height="3" fill="#ff2a6d"/>
      <rect x="1218" y="218" width="64" height="4" fill="#ff2a6d"/>
      <rect x="1238" y="226" width="42" height="3" fill="#00f0ff"/>
      <rect x="652" y="122" width="44" height="3" fill="#67e8f9"/>
      <rect x="912" y="476" width="52" height="3" fill="#ff2a6d"/>
    </g>

    <!-- 透視裂解異次元地面 -->
    <rect x="0" y="605" width="1600" height="295" fill="url(#${id('Floor')})"/>
    <ellipse cx="800" cy="635" rx="460" ry="72" fill="url(#${id('FloorRift')})"/>
    <line x1="0" y1="607" x2="1600" y2="607" stroke="#2d1244" stroke-width="5"/>
    <line x1="620" y1="607" x2="980" y2="607" stroke="#ff2a6d" stroke-width="3" opacity="0.72"/>
    <!-- 透視數位格線 -->
    <g stroke="rgba(168,85,247,0.28)" stroke-width="2.4" fill="none">
      <path d="M0 658 H1600 M0 722 H1600 M0 802 H1600"/>
      <path d="M180 607 L70 900 M400 607 L320 900 M615 607 L575 900 M800 607 L800 900 M985 607 L1025 900 M1200 607 L1280 900 M1420 607 L1530 900"/>
    </g>
    <!-- 從裂縫延伸至地面的發光青紅地裂 -->
    <g fill="none" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" opacity="0.72">
      <path d="M786 607 L720 652 L650 676 L545 734 L468 762" stroke="#00f0ff"/>
      <path d="M814 607 L888 656 L962 684 L1068 742 L1145 772" stroke="#ff2a6d"/>
      <path d="M800 607 L788 688 L818 764 L792 854" stroke="#f472b6" opacity="0.58"/>
    </g>

    <!-- 虛空星點微塵 -->
    <g opacity="0.62">
      <circle cx="348" cy="272" r="2.2" fill="#67e8f9"/><circle cx="486" cy="148" r="2" fill="#ff2a6d"/>
      <circle cx="668" cy="296" r="2.4" fill="#00f0ff"/><circle cx="932" cy="284" r="2.4" fill="#ff2a6d"/>
      <circle cx="1114" cy="144" r="2" fill="#67e8f9"/><circle cx="1248" cy="288" r="2.2" fill="#ff2a6d"/>
    </g>
  </svg>`;
}

// ==================== 手繪「終焉 CodeName:Lee」專屬戰鬥場景：尖塔之巔・密文王座殿 SVG ====================
function getFinalLeeSceneSVG(sfx = '0') {
  const id = name => `lee_${name}_${sfx}`;
  return `<svg class="dungeon-bg-svg-lee" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="${id('Sky')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0b0509"/>
        <stop offset="50%" stop-color="#1d0b14"/>
        <stop offset="88%" stop-color="#31111a"/>
        <stop offset="100%" stop-color="#1a090e"/>
      </linearGradient>
      <radialGradient id="${id('Eclipse')}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="rgba(225,29,72,0.42)"/>
        <stop offset="46%" stop-color="rgba(217,119,6,0.18)"/>
        <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
      </radialGradient>
      <linearGradient id="${id('Pillar')}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#2c1d24"/>
        <stop offset="55%" stop-color="#1b1116"/>
        <stop offset="100%" stop-color="#0e080b"/>
      </linearGradient>
      <linearGradient id="${id('Glass')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#be123c" stop-opacity="0.58"/>
        <stop offset="55%" stop-color="#9f1239" stop-opacity="0.42"/>
        <stop offset="100%" stop-color="#d97706" stop-opacity="0.34"/>
      </linearGradient>
      <linearGradient id="${id('ThroneWall')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#24151c"/>
        <stop offset="100%" stop-color="#12090d"/>
      </linearGradient>
      <linearGradient id="${id('Floor')}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#281b21"/>
        <stop offset="48%" stop-color="#181014"/>
        <stop offset="100%" stop-color="#0a0608"/>
      </linearGradient>
      <radialGradient id="${id('BrazierGlow')}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="rgba(244,63,94,0.44)"/>
        <stop offset="42%" stop-color="rgba(245,158,11,0.20)"/>
        <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
      </radialGradient>
      <radialGradient id="${id('FloorBrazier')}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="rgba(245,158,11,0.22)"/>
        <stop offset="100%" stop-color="rgba(0,0,0,0)"/>
      </radialGradient>
    </defs>

    <!-- 尖塔之巔緋紅蝕月夜幕 -->
    <rect width="1600" height="620" fill="url(#${id('Sky')})"/>
    <circle class="lee-eclipse-halo" cx="800" cy="255" r="390" fill="url(#${id('Eclipse')})"/>

    <!-- 後景哥德大殿高牆與四扇緋紅彩繪尖窗 -->
    <rect x="220" y="95" width="1160" height="515" fill="url(#${id('ThroneWall')})" stroke="#0a0508" stroke-width="5"/>
    <rect x="215" y="88" width="1170" height="18" fill="#36222a" stroke="#0a0508" stroke-width="4"/>
    <g stroke="#0e070a" stroke-width="3.5">
      <path d="M312 480 V206 Q362 142 412 206 V480 Z" fill="url(#${id('Glass')})"/>
      <path d="M472 480 V222 Q518 164 564 222 V480 Z" fill="url(#${id('Glass')})"/>
      <path d="M1036 480 V222 Q1082 164 1128 222 V480 Z" fill="url(#${id('Glass')})"/>
      <path d="M1188 480 V206 Q1238 142 1288 206 V480 Z" fill="url(#${id('Glass')})"/>
    </g>
    <!-- 尖窗幾何鉛條格紋 -->
    <g stroke="#14090e" stroke-width="2.5" opacity="0.82">
      <line x1="362" y1="158" x2="362" y2="480"/><line x1="312" y1="286" x2="412" y2="286"/><line x1="312" y1="382" x2="412" y2="382"/>
      <line x1="518" y1="176" x2="518" y2="480"/><line x1="472" y1="296" x2="564" y2="296"/><line x1="472" y1="388" x2="564" y2="388"/>
      <line x1="1082" y1="176" x2="1082" y2="480"/><line x1="1036" y1="296" x2="1128" y2="296"/><line x1="1036" y1="388" x2="1128" y2="388"/>
      <line x1="1238" y1="158" x2="1238" y2="480"/><line x1="1188" y1="286" x2="1288" y2="286"/><line x1="1188" y1="382" x2="1288" y2="382"/>
    </g>

    <!-- 中央王座殿拱門與「三重密鑰鎖界」巨型幾何星盤 -->
    <g>
      <path d="M625 608 V215 Q800 62 975 215 V608 Z" fill="#13090e" stroke="#4a2b34" stroke-width="6"/>
      <path d="M648 608 V228 Q800 94 952 228 V608 Z" fill="#0d060a" stroke="#b98b3c" stroke-width="2.5" opacity="0.82"/>
      <!-- 三重加密鎖界星盤底層靜態外框（動態旋轉環與脈動交由輕量 Canvas 疊層流暢渲染） -->
      <g fill="none" stroke-linecap="round">
        <circle cx="800" cy="278" r="134" stroke="#b98b3c" stroke-width="3.2" opacity="0.52"/>
        <circle cx="800" cy="278" r="78" stroke="#e6be6a" stroke-width="2" opacity="0.34"/>
        <!-- 中央終焉鎖孔徽章 -->
        <polygon points="800,236 834,278 800,320 766,278" fill="#2c0d18" stroke="#fde68a" stroke-width="3"/>
        <circle cx="800" cy="272" r="9" fill="#f43f5e" stroke="#fef08a" stroke-width="2"/>
        <polygon points="795,280 805,280 808,298 792,298" fill="#fde68a"/>
      </g>
      <!-- 王座高台階與黑曜石王座剪影 -->
      <rect x="688" y="552" width="224" height="56" fill="#23141b" stroke="#0b0608" stroke-width="4"/>
      <rect x="720" y="520" width="160" height="34" fill="#2d1a23" stroke="#0b0608" stroke-width="3.5"/>
      <polygon points="752,520 762,404 800,378 838,404 848,520" fill="#1c0f16" stroke="#b98b3c" stroke-width="3"/>
      <line x1="800" y1="398" x2="800" y2="514" stroke="#e11d48" stroke-width="2.4" opacity="0.62"/>
    </g>

    <!-- 左右前景：刻有黃金密文迴路的巨型黑曜石王座柱 -->
    <g>
      <!-- 左柱 -->
      <path d="M0 0 H248 L236 610 H0 Z" fill="url(#${id('Pillar')})" stroke="#090507" stroke-width="5"/>
      <g stroke="rgba(8,4,6,0.62)" stroke-width="3" fill="none">
        <path d="M0 120 H246 M0 245 H244 M0 370 H242 M0 495 H238"/>
        <path d="M124 0 V120 M176 120 V245 M96 245 V370 M164 370 V495"/>
      </g>
      <!-- 左柱黃金密文電路紋 -->
      <g fill="none" stroke="#d4a84f" stroke-width="2.6" opacity="0.58">
        <path d="M196 36 V168 L162 202 V338 L196 372 V540"/>
        <circle cx="196" cy="36" r="5" fill="#f43f5e"/><circle cx="162" cy="270" r="5" fill="#fde68a"/>
        <polygon points="196,536 206,550 196,564 186,550" fill="#d4a84f"/>
      </g>
      <!-- 左側皇室黑紅旗幟 -->
      <path d="M210 154 H268 V338 L239 306 L210 338 Z" fill="#7f1d1d" stroke="#d4a84f" stroke-width="3.2"/>
      <polygon points="239,198 253,222 239,246 225,222" fill="none" stroke="#fde68a" stroke-width="2.6"/>

      <!-- 右柱 -->
      <path d="M1600 0 H1352 L1364 610 H1600 Z" fill="url(#${id('Pillar')})" stroke="#090507" stroke-width="5"/>
      <g stroke="rgba(8,4,6,0.62)" stroke-width="3" fill="none">
        <path d="M1354 120 H1600 M1356 245 H1600 M1358 370 H1600 M1362 495 H1600"/>
        <path d="M1476 0 V120 M1424 120 V245 M1504 245 V370 M1436 370 V495"/>
      </g>
      <!-- 右柱黃金密文電路紋 -->
      <g fill="none" stroke="#d4a84f" stroke-width="2.6" opacity="0.58">
        <path d="M1404 36 V168 L1438 202 V338 L1404 372 V540"/>
        <circle cx="1404" cy="36" r="5" fill="#f43f5e"/><circle cx="1438" cy="270" r="5" fill="#fde68a"/>
        <polygon points="1404,536 1414,550 1404,564 1394,550" fill="#d4a84f"/>
      </g>
      <!-- 右側皇室黑紅旗幟 -->
      <path d="M1332 154 H1390 V338 L1361 306 L1332 338 Z" fill="#7f1d1d" stroke="#d4a84f" stroke-width="3.2"/>
      <polygon points="1361,198 1375,222 1361,246 1347,222" fill="none" stroke="#fde68a" stroke-width="2.6"/>
    </g>

    <!-- 兩側終焉祭壇火盆與緋金光暈（動態火舌搖曳） -->
    <circle class="lee-brazier-halo" cx="372" cy="378" r="245" fill="url(#${id('BrazierGlow')})"/>
    <circle class="lee-brazier-halo" cx="1228" cy="378" r="245" fill="url(#${id('BrazierGlow')})"/>
    <g transform="translate(348,370)">
      <g class="lee-brazier-flame">
        <path d="M24 -28 C44 -4 44 20 24 32 C4 20 4 -4 24 -28 Z" fill="#e11d48"/>
        <path d="M24 -12 C36 4 36 20 24 30 C12 20 12 4 24 -12 Z" fill="#f59e0b"/>
        <path d="M24 2 C30 12 30 22 24 28 C18 22 18 12 24 2 Z" fill="#fef08a"/>
      </g>
      <polygon points="0,28 48,28 38,54 10,54" fill="#2d1d24" stroke="#b98b3c" stroke-width="3"/>
      <rect x="18" y="54" width="12" height="162" fill="#22161c" stroke="#0b0608" stroke-width="2.5"/>
      <polygon points="4,216 44,216 48,236 0,236" fill="#2d1d24" stroke="#0b0608" stroke-width="3"/>
    </g>
    <g transform="translate(1204,370)">
      <g class="lee-brazier-flame b-right">
        <path d="M24 -28 C44 -4 44 20 24 32 C4 20 4 -4 24 -28 Z" fill="#e11d48"/>
        <path d="M24 -12 C36 4 36 20 24 30 C12 20 12 4 24 -12 Z" fill="#f59e0b"/>
        <path d="M24 2 C30 12 30 22 24 28 C18 22 18 12 24 2 Z" fill="#fef08a"/>
      </g>
      <polygon points="0,28 48,28 38,54 10,54" fill="#2d1d24" stroke="#b98b3c" stroke-width="3"/>
      <rect x="18" y="54" width="12" height="162" fill="#22161c" stroke="#0b0608" stroke-width="2.5"/>
      <polygon points="4,216 44,216 48,236 0,236" fill="#2d1d24" stroke="#0b0608" stroke-width="3"/>
    </g>

    <!-- 黑曜石與金線鑲嵌透視王座地磚 -->
    <rect x="0" y="605" width="1600" height="295" fill="url(#${id('Floor')})"/>
    <ellipse cx="372" cy="642" rx="205" ry="42" fill="url(#${id('FloorBrazier')})"/>
    <ellipse cx="1228" cy="642" rx="205" ry="42" fill="url(#${id('FloorBrazier')})"/>
    <line x1="0" y1="607" x2="1600" y2="607" stroke="#0a0507" stroke-width="6"/>
    <g stroke="rgba(10,5,8,0.62)" stroke-width="3" fill="none">
      <path d="M0 660 H1600 M0 726 H1600 M0 806 H1600"/>
      <path d="M175 607 L80 900 M400 607 L330 900 M625 607 L590 900 M800 607 L800 900 M975 607 L1010 900 M1200 607 L1270 900 M1425 607 L1520 900"/>
    </g>
    <!-- 地面黃金密文鑲線 -->
    <g stroke="rgba(212,168,79,0.28)" stroke-width="2.4" fill="none">
      <path d="M512 660 H1088 M442 726 H1158"/>
      <path d="M625 607 L590 900 M975 607 L1010 900"/>
      <polygon points="800,668 852,726 800,784 748,726"/>
    </g>

    <!-- 漂浮緋金灰燼光點 -->
    <g opacity="0.54">
      <circle cx="332" cy="290" r="2.4" fill="#fbbf24"/><circle cx="420" cy="318" r="2" fill="#f43f5e"/>
      <circle cx="678" cy="235" r="1.8" fill="#fde68a"/><circle cx="924" cy="242" r="1.8" fill="#fde68a"/>
      <circle cx="1182" cy="312" r="2" fill="#f43f5e"/><circle cx="1268" cy="282" r="2.4" fill="#fbbf24"/>
    </g>
  </svg>`;
}

let voidFxRaf = 0;
let voidFxPopupTimer = 0;
let leeFxRaf = 0;

function injectDungeonBackdrops() {
  const svg = getDungeonSceneSVG();
  document.querySelectorAll('.dungeon-scene').forEach((sc, idx) => {
    if (!sc.querySelector('.dungeon-bg-svg')) {
      sc.insertAdjacentHTML('afterbegin', svg);
    }
    if (!sc.querySelector('.dungeon-bg-svg-hc')) {
      sc.insertAdjacentHTML('afterbegin', getHumanCitySceneSVG(String(idx)));
    }
    if (!sc.querySelector('.dungeon-bg-svg-void')) {
      sc.insertAdjacentHTML('afterbegin', getVoidDimensionSceneSVG(String(idx)));
    }
    if (!sc.querySelector('.dungeon-bg-svg-lee')) {
      sc.insertAdjacentHTML('afterbegin', getFinalLeeSceneSVG(String(idx)));
    }
  });
}

function getActiveSceneTheme() {
  if (!G) return 'corridor';
  if (G.act === 3 || (G.combat && G.combat.kind === 'primordial_boss')) return 'void';
  if (G.combat && (G.combat.kind === 'final_boss' || (Array.isArray(G.combat.enemies) && G.combat.enemies.some(e => e.id === 'en_final_boss')))) return 'final-lee';
  if (G.act === 1 && G.act1Variant === 'human_city') return 'human-city';
  return 'corridor';
}

function syncDungeonBackdrops() {
  const theme = getActiveSceneTheme();
  const isLeePhase2 = theme === 'final-lee' && !!(G && G.combat && Array.isArray(G.combat.enemies) && G.combat.enemies.some(e => e.art === 'boss_final_awakened'));
  leeFxPhase2 = isLeePhase2;
  document.querySelectorAll('.dungeon-scene').forEach(sc => {
    sc.classList.toggle('theme-human-city', theme === 'human-city');
    sc.classList.toggle('theme-void', theme === 'void');
    sc.classList.toggle('theme-final-lee', theme === 'final-lee');
    sc.classList.toggle('lee-phase2', isLeePhase2);
  });
  if (theme === 'void' && currentScreenId === 'scr-combat') startVoidCombatFx();
  else stopVoidCombatFx();
  if (theme === 'final-lee' && currentScreenId === 'scr-combat') startLeeCombatFx();
  else stopLeeCombatFx();
}

let leeFxCleanup = null;
let leeFxSprites = null;
let leeFxPhase2 = false;

function buildLeeFxSprites() {
  if (leeFxSprites) return leeFxSprites;
  const mk = (w, h, fn) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    fn(c.getContext('2d'), w, h);
    return c;
  };
  const drawTri = (g, cx, cy, r, ang) => {
    g.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = ang + k * (Math.PI * 2 / 3);
      const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
      if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath();
    g.stroke();
  };
  const outerRing = mk(304, 304, (g, w, h) => {
    const cx = w * 0.5, cy = h * 0.5;
    g.strokeStyle = '#e6be6a';
    g.lineWidth = 3.2;
    g.lineCap = 'round';
    g.beginPath();
    for (let t = 0; t < 8; t++) {
      const a = t * (Math.PI / 4);
      g.moveTo(cx + Math.cos(a) * 126, cy + Math.sin(a) * 126);
      g.lineTo(cx + Math.cos(a) * 142, cy + Math.sin(a) * 142);
    }
    g.stroke();
  });
  const makeMidRing = (ringCol, triCol) => mk(272, 272, (g, w, h) => {
    const cx = w * 0.5, cy = h * 0.5;
    g.strokeStyle = ringCol;
    g.lineWidth = 2.8;
    g.setLineDash([20, 12]);
    g.beginPath(); g.arc(cx, cy, 112, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    g.strokeStyle = triCol;
    g.lineWidth = 2.2;
    drawTri(g, cx, cy, 122, Math.PI / 2);
  });
  const innerTri = mk(272, 272, (g, w, h) => {
    g.strokeStyle = '#e6be6a';
    g.lineWidth = 2.2;
    drawTri(g, w * 0.5, h * 0.5, 122, -Math.PI / 2);
  });
  const makeGlowDot = (sz, c0, c1, c2) => mk(sz, sz, (g, w, h) => {
    const r = w * 0.5;
    const gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, c0);
    gr.addColorStop(0.45, c1);
    gr.addColorStop(1, c2);
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
  const GLYPHS = ['3DES', 'KEY', 'LOCK', 'E-D-E', '◇', '0xEE', 'FIN'];
  const makeGlyphs = (col) => GLYPHS.map(txt => mk(72, 26, (g) => {
    g.font = 'bold 16px Consolas, monospace';
    g.textBaseline = 'middle';
    g.fillStyle = col;
    g.fillText(txt, 2, 14);
  }));
  leeFxSprites = {
    outerRing,
    midRingP1: makeMidRing('rgba(225,29,72,0.82)', 'rgba(244,63,94,0.58)'),
    midRingP2: makeMidRing('rgba(251,113,133,0.92)', 'rgba(253,224,71,0.68)'),
    innerTri,
    emberGold: makeGlowDot(24, '#fef9c3', 'rgba(251,191,36,0.85)', 'rgba(251,191,36,0)'),
    emberRed: makeGlowDot(24, '#ffe4e6', 'rgba(244,63,94,0.88)', 'rgba(244,63,94,0)'),
    circuitOrb: makeGlowDot(36, '#fef08a', 'rgba(251,191,36,0.62)', 'rgba(244,63,94,0)'),
    brazierGlow: makeGlowDot(128, 'rgba(254,240,138,0.55)', 'rgba(245,158,11,0.24)', 'rgba(225,29,72,0)'),
    glyphsP1: makeGlyphs('#e6be6a'),
    glyphsP2: makeGlyphs('#fb7185')
  };
  return leeFxSprites;
}

function stopLeeCombatFx() {
  if (leeFxRaf) { cancelAnimationFrame(leeFxRaf); leeFxRaf = 0; }
  if (leeFxCleanup) { leeFxCleanup(); leeFxCleanup = null; }
}

function startLeeCombatFx() {
  const layer = document.getElementById('lee-fx-layer');
  const canvas = document.getElementById('lee-fx-canvas');
  if (!layer || !canvas) return;
  if (leeFxRaf) return;

  const ctx = canvas.getContext('2d', { alpha: true });
  const spr = buildLeeFxSprites();
  const lowPower = document.documentElement.classList.contains('android-low-power')
    || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const maxEmbers = lowPower ? 30 : 48;
  const embers = Array.from({ length: maxEmbers }, (_, i) => ({
    x: 120 + Math.random() * 1360,
    y: Math.random() * 880,
    vy: 30 + Math.random() * 50,
    phase: Math.random() * Math.PI * 2,
    amp: 8 + Math.random() * 16,
    sz: 9 + Math.random() * 11,
    crimson: i % 3 === 0,
    alpha: 0.42 + Math.random() * 0.50
  }));
  const runeCnt = lowPower ? 6 : 9;
  const runes = Array.from({ length: runeCnt }, () => ({
    x: 140 + Math.random() * 1300,
    y: Math.random() * 860,
    vy: 15 + Math.random() * 18,
    idx: Math.floor(Math.random() * spr.glyphsP1.length),
    alpha: 0.18 + Math.random() * 0.18
  }));
  // 固定容量震波池（零陣列 GC 配置）
  const waves = [{ active: true, r: 42, a: 0.52 }, { active: false, r: 0, a: 0 }, { active: false, r: 0, a: 0 }];

  // 僅於尺寸變更時配置畫布緩衝（手機上限 540px、桌面 960px 寬由 GPU 硬體縮放，穩定 60–120+ FPS）
  let cachedW = 0, cachedH = 0, sScale = 1, ox = 0, oy = 0, astroX = 0, astroY = 0;
  const syncSize = () => {
    const lw = Math.max(1, layer.clientWidth);
    const lh = Math.max(1, layer.clientHeight);
    const maxW = lowPower ? 540 : 960;
    const ratio = Math.min(1, maxW / lw);
    const w = Math.max(1, Math.round(lw * ratio));
    const h = Math.max(1, Math.round(lh * ratio));
    if (w !== cachedW || h !== cachedH) {
      cachedW = w; cachedH = h;
      canvas.width = w; canvas.height = h;
      sScale = Math.max(w / 1600, h / 900);
      ox = (w - 1600 * sScale) * 0.5;
      oy = (h - 900 * sScale) * 0.5;
      astroX = ox + 800 * sScale;
      astroY = oy + 278 * sScale;
    }
  };
  syncSize();
  const onResize = () => syncSize();
  window.addEventListener('resize', onResize);
  leeFxCleanup = () => window.removeEventListener('resize', onResize);

  let lastTs = performance.now();
  let lastWave = lastTs;
  let elapsed = 0;

  const drawFrame = (now) => {
    if (getActiveSceneTheme() !== 'final-lee' || currentScreenId !== 'scr-combat') {
      stopLeeCombatFx();
      return;
    }
    // 不人為限幀：完全貼合螢幕原生刷新率（60Hz / 90Hz / 120Hz）以 Delta-Time 流暢運行！
    leeFxRaf = requestAnimationFrame(drawFrame);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) * 0.001));
    lastTs = now;
    elapsed += dt;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cachedW, cachedH);
    ctx.setTransform(sScale, 0, 0, sScale, ox, oy);

    const p2 = leeFxPhase2;
    const spd = p2 ? 1.85 : 1.0;

    // 1. 彩窗斜射光束（零字串配置）
    const rayShift = Math.sin(elapsed * (p2 ? 1.1 : 0.65)) * 18;
    ctx.fillStyle = p2 ? '#f43f5e' : '#e11d48';
    ctx.globalAlpha = p2 ? 0.08 : 0.05;
    ctx.beginPath();
    ctx.moveTo(300 + rayShift, 90); ctx.lineTo(445 + rayShift, 90);
    ctx.lineTo(580 + rayShift, 610); ctx.lineTo(420 + rayShift, 610);
    ctx.moveTo(1060 - rayShift, 90); ctx.lineTo(1205 - rayShift, 90);
    ctx.lineTo(1320 - rayShift, 610); ctx.lineTo(1165 - rayShift, 610);
    ctx.fill();

    // 2. 三重密鑰星盤（直接矩陣旋轉 + 預烘烤貼圖，零 save/restore 堆疊開銷）
    const a1 = elapsed * 0.16 * spd;
    let cs = Math.cos(a1) * sScale, sn = Math.sin(a1) * sScale;
    ctx.globalAlpha = 0.82;
    ctx.setTransform(cs, sn, -sn, cs, astroX, astroY);
    ctx.drawImage(spr.outerRing, -152, -152);

    const a2 = -elapsed * 0.24 * spd;
    cs = Math.cos(a2) * sScale; sn = Math.sin(a2) * sScale;
    ctx.globalAlpha = 0.92;
    ctx.setTransform(cs, sn, -sn, cs, astroX, astroY);
    ctx.drawImage(p2 ? spr.midRingP2 : spr.midRingP1, -136, -136);

    const a3 = elapsed * 0.19 * spd;
    cs = Math.cos(a3) * sScale; sn = Math.sin(a3) * sScale;
    ctx.globalAlpha = 0.72;
    ctx.setTransform(cs, sn, -sn, cs, astroX, astroY);
    ctx.drawImage(spr.innerTri, -136, -136);

    ctx.setTransform(sScale, 0, 0, sScale, ox, oy);

    // 中央鎖孔脈動光圈
    const corePulse = 0.5 + 0.5 * Math.sin(elapsed * (p2 ? 4.2 : 2.1));
    const cr = 40 + corePulse * 10;
    ctx.strokeStyle = p2 ? '#fde047' : '#f43f5e';
    ctx.globalAlpha = p2 ? (0.36 + corePulse * 0.52) : (0.28 + corePulse * 0.42);
    ctx.lineWidth = 2.4 + corePulse * 1.8;
    ctx.beginPath();
    ctx.moveTo(800, 278 - cr); ctx.lineTo(800 + cr * 0.82, 278);
    ctx.lineTo(800, 278 + cr); ctx.lineTo(800 - cr * 0.82, 278);
    ctx.closePath();
    ctx.stroke();

    // 3. 左右巨柱密文電路流光點（貼圖快速繪製）
    const cProg = (elapsed * (p2 ? 0.55 : 0.28)) % 1;
    const cyFlow = 36 + cProg * 504;
    const cxL = (cyFlow > 202 && cyFlow < 338) ? 162 : 196;
    const cxR = (cyFlow > 202 && cyFlow < 338) ? 1438 : 1404;
    ctx.globalAlpha = p2 ? 0.95 : 0.82;
    ctx.drawImage(spr.circuitOrb, cxL - 18, cyFlow - 18);
    ctx.drawImage(spr.circuitOrb, cxR - 18, cyFlow - 18);

    // 4. 雙座祭壇火盆動態光暈搖曳
    const fl1 = 0.55 + 0.30 * Math.sin(elapsed * 5.2);
    const fl2 = 0.55 + 0.30 * Math.sin(elapsed * 5.2 + 2.1);
    const bs1 = 96 + fl1 * 36, bs2 = 96 + fl2 * 36;
    ctx.globalAlpha = fl1 * 0.72;
    ctx.drawImage(spr.brazierGlow, 372 - bs1 * 0.5, 372 - bs1 * 0.5, bs1, bs1);
    ctx.globalAlpha = fl2 * 0.72;
    ctx.drawImage(spr.brazierGlow, 1228 - bs2 * 0.5, 372 - bs2 * 0.5, bs2, bs2);

    // 5. 終焉鎖界震波（零配置物件池）
    const wavePeriod = p2 ? 2400 : 4200;
    if (now - lastWave >= wavePeriod) {
      lastWave = now;
      for (let i = 0; i < waves.length; i++) {
        if (!waves[i].active) { waves[i].active = true; waves[i].r = 42; waves[i].a = p2 ? 0.65 : 0.45; break; }
      }
    }
    const waveDecay = 1 - 1.27 * dt;
    const waveStep = dt * (p2 ? 260 : 175);
    for (let i = 0; i < waves.length; i++) {
      const wv = waves[i];
      if (!wv.active) continue;
      wv.r += waveStep;
      wv.a *= waveDecay;
      if (wv.r > 860 || wv.a < 0.02) { wv.active = false; continue; }
      ctx.strokeStyle = p2 ? '#f43f5e' : '#e6be6a';
      ctx.globalAlpha = wv.a;
      ctx.lineWidth = p2 ? 2.6 : 2.0;
      ctx.beginPath(); ctx.arc(800, 278, wv.r, 0, Math.PI * 2); ctx.stroke();
      const dr = wv.r * 0.78;
      ctx.strokeStyle = '#fde047';
      ctx.globalAlpha = wv.a * 0.62;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(800, 278 - dr); ctx.lineTo(800 + dr, 278);
      ctx.lineTo(800, 278 + dr); ctx.lineTo(800 - dr, 278);
      ctx.closePath(); ctx.stroke();
    }

    // 6. 升騰密文聖紋符碼（預烘烤貼圖，完全零 fillText 耗時）
    const gSet = p2 ? spr.glyphsP2 : spr.glyphsP1;
    const gBoost = p2 ? 1.35 : 1.0;
    for (let i = 0; i < runes.length; i++) {
      const rn = runes[i];
      rn.y -= rn.vy * spd * dt;
      if (rn.y < -30) {
        rn.y = 920;
        rn.x = 140 + Math.random() * 1300;
        rn.idx = Math.floor(Math.random() * gSet.length);
      }
      ctx.globalAlpha = Math.min(0.45, rn.alpha * gBoost);
      ctx.drawImage(gSet[rn.idx], rn.x, rn.y);
    }

    // 7. 飄浮緋金餘燼火花（預烘烤柔光貼圖 GPU 批次繪製）
    const activeEmbers = p2 ? maxEmbers : Math.floor(maxEmbers * 0.72);
    for (let i = 0; i < activeEmbers; i++) {
      const em = embers[i];
      em.y -= em.vy * spd * dt;
      em.phase += 1.9 * spd * dt;
      if (em.y < -24) {
        em.y = 910;
        em.x = Math.random() < 0.55
          ? (Math.random() < 0.5 ? 260 + Math.random() * 220 : 1120 + Math.random() * 220)
          : (120 + Math.random() * 1360);
      }
      const px = em.x + Math.sin(em.phase) * em.amp;
      const sz = em.sz * (p2 ? 1.15 : 1.0);
      const half = sz * 0.5;
      ctx.globalAlpha = em.alpha;
      ctx.drawImage((em.crimson || (p2 && (i & 1) === 0)) ? spr.emberRed : spr.emberGold, px - half, em.y - half, sz, sz);
    }
    ctx.globalAlpha = 1;
  };
  leeFxRaf = requestAnimationFrame(drawFrame);
}

let voidFxCleanup = null;
let voidFxGlyphs = null;

function buildVoidFxGlyphs() {
  if (voidFxGlyphs) return voidFxGlyphs;
  const tags = ['0x00', '0x1A', '0x3F', '0x66', '0x7C', '0x8E', '0xA4', '0xC9', '0xDE', '0xEE', '0xF0', '0xFF'];
  const mk = (txt, col) => {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 14;
    const g = c.getContext('2d');
    g.font = 'bold 9px monospace';
    g.textBaseline = 'middle';
    g.fillStyle = col;
    g.fillText(txt, 1, 7);
    return c;
  };
  voidFxGlyphs = {
    cyan: tags.map(t => mk(t, 'rgba(103,232,249,0.42)')),
    pink: tags.map(t => mk(t, 'rgba(255,133,162,0.42)'))
  };
  return voidFxGlyphs;
}

function stopVoidCombatFx() {
  if (voidFxRaf) { cancelAnimationFrame(voidFxRaf); voidFxRaf = 0; }
  if (voidFxPopupTimer) { clearTimeout(voidFxPopupTimer); voidFxPopupTimer = 0; }
  if (voidFxCleanup) { voidFxCleanup(); voidFxCleanup = null; }
  const host = document.getElementById('void-glitch-windows');
  if (host) host.innerHTML = '';
}

function startVoidCombatFx() {
  const layer = document.getElementById('void-fx-layer');
  const canvas = document.getElementById('void-noise-canvas');
  const winHost = document.getElementById('void-glitch-windows');
  if (!layer || !canvas || !winHost) return;
  if (voidFxRaf) return;

  const ctx = canvas.getContext('2d', { alpha: true });
  const glyphs = buildVoidFxGlyphs();
  const lowPower = document.documentElement.classList.contains('android-low-power')
    || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const HEX = '0123456789ABCDEF';
  const rHex = (n) => Array.from({ length: n }, () => HEX[Math.floor(Math.random() * 16)]).join('');
  let w = 1, h = 1;
  const syncVoidSize = () => {
    const lw = Math.max(1, layer.clientWidth);
    const lh = Math.max(1, layer.clientHeight);
    const ratio = Math.min(0.5, (lowPower ? 420 : 640) / lw);
    w = Math.max(1, Math.round(lw * ratio));
    h = Math.max(1, Math.round(lh * ratio));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  };
  syncVoidSize();
  window.addEventListener('resize', syncVoidSize);
  voidFxCleanup = () => window.removeEventListener('resize', syncVoidSize);

  let lastDraw = 0;
  const frameInterval = lowPower ? 33 : 28;

  const drawFrame = (now) => {
    if (getActiveSceneTheme() !== 'void' || currentScreenId !== 'scr-combat') {
      stopVoidCombatFx();
      return;
    }
    voidFxRaf = requestAnimationFrame(drawFrame);
    if (now - lastDraw < frameInterval) return;
    lastDraw = now;
    ctx.clearRect(0, 0, w, h);

    // 細緻異次元噪點微粒
    const dotCount = lowPower ? 26 : 65;
    for (let i = 0; i < dotCount; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const bw = 1 + Math.random() * 4;
      const bh = 1 + Math.random() * 1.8;
      ctx.fillStyle = Math.random() < 0.45 ? 'rgba(255,42,109,0.28)' : (Math.random() < 0.78 ? 'rgba(0,240,255,0.26)' : 'rgba(255,255,255,0.22)');
      ctx.fillRect(x, y, bw, bh);
    }

    // 隨機橫向色差撕裂條紋
    if (Math.random() < (lowPower ? 0.22 : 0.45)) {
      const bars = 1 + Math.floor(Math.random() * 3);
      for (let b = 0; b < bars; b++) {
        const y = Math.random() * h * 0.85;
        const bh = 1 + Math.random() * 3.5;
        const segX = Math.random() * w * 0.6;
        const segW = w * (0.2 + Math.random() * 0.55);
        ctx.fillStyle = b % 2 === 0 ? 'rgba(255,42,109,0.22)' : 'rgba(0,240,255,0.22)';
        ctx.fillRect(segX, y, segW, bh);
      }
    }

    // 虛空裂縫十六進位漂浮碎片（預烘烤離屏貼圖，零每幀 fillText）
    const glyphCnt = lowPower ? 4 : 8;
    const gLen = glyphs.cyan.length;
    for (let g = 0; g < glyphCnt; g++) {
      const spr = (g & 1) === 0 ? glyphs.cyan[(Math.random() * gLen) | 0] : glyphs.pink[(Math.random() * gLen) | 0];
      ctx.drawImage(spr, Math.random() * w, Math.random() * h * 0.72);
    }
  };
  voidFxRaf = requestAnimationFrame(drawFrame);

  const ERR_TEMPLATES = [
    () => ({ title: '⚠ SYSTEM_FAULT.EXE', body: `<b>ERR_0x${rHex(6)}</b>\nREALITY_PAGE_FAULT\nADDR: 0x00000666`, cyan: false }),
    () => ({ title: '⛔ KERNEL_PANIC', body: `<b>SEGFAULT :: SECTOR_0</b>\nNULL_SOVEREIGN_DEREF\nPID 666 [CORRUPTED]`, cyan: true }),
    () => ({ title: '⚠ TIMELINE_DESYNC', body: `<b>0x${rHex(4)}_${rHex(4)}</b>\nWORLD_THREAD_DEADLOCK\nRETRY: IMPOSSIBLE`, cyan: false }),
    () => ({ title: '✖ MEM_OVERRIDE', body: `<b>STACK_OVERFLOW</b>\nDIM_RIFT_INTEGRITY: 0%\nSEED: 0x${rHex(8)}`, cyan: true }),
    () => ({ title: '⚠ ACCESS_VIOLATION', body: `<b>0xDEAD_${rHex(4)}</b>\nNO_EXIT_DESCRIPTOR\nSOVEREIGN_OVERRIDE`, cyan: false })
  ];
  const SAFE_SLOTS = [
    { left: '4%',  top: '4%' },
    { left: '37%', top: '3%' },
    { left: '70%', top: '5%' },
    { left: '28%', top: '26%' },
    { left: '54%', top: '22%' }
  ];
  let lastSlot = -1;
  const spawnWindow = () => {
    if (getActiveSceneTheme() !== 'void' || currentScreenId !== 'scr-combat') return;
    if (winHost.children.length < 2) {
      let slotIdx = Math.floor(Math.random() * SAFE_SLOTS.length);
      if (slotIdx === lastSlot) slotIdx = (slotIdx + 1) % SAFE_SLOTS.length;
      lastSlot = slotIdx;
      const slot = SAFE_SLOTS[slotIdx];
      const tpl = ERR_TEMPLATES[Math.floor(Math.random() * ERR_TEMPLATES.length)]();
      const box = document.createElement('div');
      box.className = 'void-glitch-win' + (tpl.cyan ? ' tone-cyan' : '');
      box.style.left = slot.left;
      box.style.top = slot.top;
      box.innerHTML = `<div class="void-gw-bar"><span>${tpl.title}</span><span>✕</span></div><div class="void-gw-body">${tpl.body}</div>`;
      winHost.appendChild(box);
      setTimeout(() => box.remove(), 3300);
    }
    voidFxPopupTimer = setTimeout(spawnWindow, (lowPower ? 3600 : 2200) + Math.random() * 2400);
  };
  voidFxPopupTimer = setTimeout(spawnWindow, 900);
}

// ==================== 敵人無外框意圖專用 SVG ====================
function getIntentSVG(it) {
  if (it.cat === 'sleep') {
    return `<svg class="intent-svg" viewBox="0 0 36 36">
      <circle cx="18" cy="18" r="15" fill="#1e1b4b" stroke="#818cf8" stroke-width="2"/>
      <text x="11" y="25" font-size="14" font-weight="900" fill="#c7d2fe" font-family="sans-serif">Z</text>
      <text x="20" y="17" font-size="10" font-weight="900" fill="#a5b4fc" font-family="sans-serif">z</text>
      <text x="25" y="12" font-size="7.5" font-weight="900" fill="#e0e7ff" font-family="sans-serif">z</text>
    </svg>`;
  }
  if (it.cat === 'core_burst' || it.coreInitial) {
    return `<svg class="intent-svg" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" fill="#263558" stroke="#7dd3fc" stroke-width="2"/><path d="m20 5-10 14h8l-3 12 12-16h-8z" fill="#fde895"/></svg>`;
  }
  if (it.cat === 'attack') {
    if (it.nuke) {
      return `<svg class="intent-svg" viewBox="0 0 36 36">
        <polygon points="18,2 22,12 33,10 25,19 31,30 18,24 5,30 11,19 3,10 14,12" fill="#dc2626" stroke="#fde047" stroke-width="1.8"/>
        <polygon points="18,8 21,15 27,15 22,20 24,26 18,22 12,26 14,20 9,15 15,15" fill="#fef08a"/>
      </svg>`;
    }
    return `<svg class="intent-svg" viewBox="0 0 36 36">
      <path d="M7 7 L15 9 L28 22 L23 27 L10 14 Z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M9 9 L25 24" stroke="#fecaca" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M18 27 L27 18 L30 21 L21 30 Z" fill="#eab308" stroke="#713f12" stroke-width="1.3"/>
      <path d="M25 25 L31 31" stroke="#92400e" stroke-width="3.6" stroke-linecap="round"/>
    </svg>`;
  }
  if (it.cat === 'defend') {
    return `<svg class="intent-svg" viewBox="0 0 36 36">
      <path d="M7 7 L18 3 L29 7 V18 C29 26 23 31 18 34 C13 31 7 26 7 18 Z" fill="#0284c7" stroke="#bae6fd" stroke-width="2"/>
      <path d="M18 6 V30 M10 14 H26" stroke="rgba(224,242,254,0.5)" stroke-width="2"/>
    </svg>`;
  }
  if (it.cat === 'buff') {
    if (it.buffIntangible > 0) {
      return `<svg class="intent-svg" viewBox="0 0 36 36">
        <path d="M10 30 V16 C10 9.5 13.6 6 18 6 C22.4 6 26 9.5 26 16 V30 L22.5 26.5 L18 30.5 L13.5 26.5 Z" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.8" stroke-linejoin="round" opacity="0.92"/>
        <circle cx="15" cy="16" r="2.2" fill="#0f172a"/><circle cx="21" cy="16" r="2.2" fill="#0f172a"/>
        <circle cx="15" cy="16" r="0.9" fill="#38bdf8"/><circle cx="21" cy="16" r="0.9" fill="#38bdf8"/>
      </svg>`;
    }
    return `<svg class="intent-svg" viewBox="0 0 36 36">
      <path d="M18 4 L29 17 H22 V31 H14 V17 H7 Z" fill="#f59e0b" stroke="#fef3c7" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M18 9 L23 15 H19.5 V27 H16.5 V15 H13 Z" fill="#fef08a" opacity="0.7"/>
    </svg>`;
  }
  return `<svg class="intent-svg" viewBox="0 0 36 36">
    <path d="M18 6 C25 6 30 11 30 18 C30 24 25 28 19 28 C14 28 11 24 11 20 C11 16 14 13 18 13 C21 13 23 15 23 18 C23 20 21 22 19 22" fill="none" stroke="#a3e635" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M12 8 C7 12 6 19 9 25 C12 30 19 32 25 30" fill="none" stroke="#c084fc" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="19" cy="19" r="2.4" fill="#f0abfc"/>
  </svg>`;
}

// ==================== 8 個隨機事件專屬手繪 CG ====================
function renderRelicIcon(relic) {
  if (relic.id === 'rel_black_poodle') return `<span class="relic-poodle-icon">${getEnemySpriteSVG('black_poodle')}</span>`;
  if (relic.id === 'rel_codename_lee') return `<span class="relic-lee-icon"><img src="${LEE_AWAKENED_PORTRAIT}" alt="CodeName:Lee"></span>`;
  return relic.icon;
}

function getEventCGSVG(evId) {
  if (evId === 'ev_black_poodle') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%" aria-label="一隻黑貴賓站在塔內石階上">
      <defs><radialGradient id="poodleCgLight" cx="52%" cy="39%" r="68%"><stop stop-color="#7e5a63"/><stop offset=".55" stop-color="#312438"/><stop offset="1" stop-color="#130f1b"/></radialGradient></defs>
      <path fill="url(#poodleCgLight)" d="M0 0h340v270H0z"/>
      <path d="M80 196V91q0-71 90-77 90 6 90 77v105M91 191V91q0-57 79-66 79 9 79 66v100" fill="none" stroke="#aa8079" stroke-opacity=".35" stroke-width="5"/>
      <path d="M0 222h340v48H0zM38 204h264v16H38zM78 188h184v14H78z" fill="#2b2534" stroke="#675565" stroke-width="2"/>
      <path d="M0 241h340M71 242l-8 26m89-27-2 26m119-24 8 24" stroke="#504253" stroke-width="2"/>
      <g transform="translate(63 35) scale(1.57)">${getEnemySpriteSVG('black_poodle')}</g>
      <g fill="#f1bd80" opacity=".7"><circle cx="65" cy="133" r="2"/><circle cx="260" cy="103" r="2"/><circle cx="281" cy="156" r="1.6"/><circle cx="142" cy="64" r="1.4"/></g>
    </svg>`;
  }
  if (evId === 'ev_altar') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs>
        <radialGradient id="cgAltar" cx="50%" cy="46%" r="58%"><stop offset="0%" stop-color="#dc2626" stop-opacity="0.55"/><stop offset="60%" stop-color="#450a0a" stop-opacity="0.45"/><stop offset="100%" stop-color="#09070c"/></radialGradient>
      </defs>
      <rect width="340" height="270" fill="#12090d"/><rect width="340" height="270" fill="url(#cgAltar)"/>
      <path d="M40 270 V40 Q170 -10 300 40 V270" fill="none" stroke="#3b181c" stroke-width="18"/>
      <polygon points="88,245 252,245 232,170 108,170" fill="#2c1d22" stroke="#7f1d1d" stroke-width="3"/>
      <rect x="96" y="158" width="148" height="16" rx="3" fill="#45272d" stroke="#ef4444" stroke-width="2"/>
      <!-- 漂浮血契密鑰 -->
      <g transform="translate(170,104)">
        <circle cx="0" cy="-16" r="22" fill="none" stroke="#f87171" stroke-width="5"/>
        <circle cx="0" cy="-16" r="10" fill="#991b1b" stroke="#fecaca" stroke-width="2"/>
        <path d="M0 6 V44 M0 24 H14 M0 36 H10" stroke="#fca5a5" stroke-width="5" stroke-linecap="round"/>
      </g>
      <!-- 蠟燭 -->
      <rect x="64" y="182" width="12" height="44" fill="#d6c7b2"/><path d="M70 164 C76 172 76 180 70 183 C64 180 64 172 70 164 Z" fill="#fbbf24"/>
      <rect x="264" y="182" width="12" height="44" fill="#d6c7b2"/><path d="M270 164 C276 172 276 180 270 183 C264 180 264 172 270 164 Z" fill="#fbbf24"/>
    </svg>`;
  }
  if (evId === 'ev_vault') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs>
        <radialGradient id="cgVault" cx="54%" cy="55%" r="55%"><stop offset="0%" stop-color="#fde047" stop-opacity="0.72"/><stop offset="55%" stop-color="#b45309" stop-opacity="0.3"/><stop offset="100%" stop-color="#0b1018"/></radialGradient>
      </defs>
      <rect width="340" height="270" fill="#10151d"/><rect width="340" height="270" fill="url(#cgVault)"/>
      <!-- 敞開的鋼鐵金庫門 -->
      <rect x="76" y="34" width="188" height="202" rx="14" fill="#1e293b" stroke="#64748b" stroke-width="5"/>
      <rect x="92" y="50" width="156" height="170" rx="8" fill="#0f172a"/>
      <polygon points="168,52 246,52 246,218 168,218" fill="rgba(250,204,21,0.22)"/>
      <polygon points="92,50 176,66 176,204 92,220" fill="#334155" stroke="#94a3b8" stroke-width="3"/>
      <circle cx="136" cy="135" r="24" fill="none" stroke="#cbd5e1" stroke-width="4"/>
      <path d="M136 111 V159 M112 135 H160" stroke="#cbd5e1" stroke-width="3"/>
      <!-- 魔鏡盒與金幣堆 -->
      <polygon points="196,174 234,174 242,208 188,208" fill="#7c3aed" stroke="#e9d5ff" stroke-width="2.5"/>
      <ellipse cx="215" cy="186" rx="14" ry="8" fill="#bae6fd"/>
      <g fill="#fbbf24" stroke="#92400e" stroke-width="1.2">
        <ellipse cx="165" cy="222" rx="12" ry="5"/><ellipse cx="188" cy="226" rx="14" ry="5"/><ellipse cx="222" cy="225" rx="13" ry="5"/>
      </g>
    </svg>`;
  }
  if (evId === 'ev_forge') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs>
        <radialGradient id="cgForge" cx="50%" cy="62%" r="55%"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.7"/><stop offset="50%" stop-color="#1d4ed8" stop-opacity="0.32"/><stop offset="100%" stop-color="#090d16"/></radialGradient>
      </defs>
      <rect width="340" height="270" fill="#0d111a"/><rect width="340" height="270" fill="url(#cgForge)"/>
      <path d="M72 250 V110 Q170 42 268 110 V250 Z" fill="#1e2430" stroke="#475569" stroke-width="5"/>
      <path d="M112 225 C106 165 142 130 170 96 C198 130 234 165 228 225 Z" fill="#0284c7" opacity="0.88"/>
      <path d="M136 225 C132 182 154 156 170 132 C186 156 208 182 204 225 Z" fill="#bae6fd"/>
      <!-- 鐵砧與懸浮符文劍 -->
      <path d="M114 218 H226 L212 240 H232 V254 H108 V240 H128 Z" fill="#334155" stroke="#94a3b8" stroke-width="2.5"/>
      <path d="M170 64 L178 148 L170 162 L162 148 Z" fill="#e0f2fe" stroke="#38bdf8" stroke-width="2"/>
      <rect x="150" y="146" width="40" height="7" rx="2" fill="#f59e0b"/>
      <g fill="#7dd3fc"><circle cx="104" cy="112" r="2.5"/><circle cx="238" cy="102" r="3"/><circle cx="212" cy="76" r="2"/></g>
    </svg>`;
  }
  if (evId === 'ev_merchant') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs>
        <radialGradient id="cgLantern" cx="68%" cy="48%" r="48%"><stop offset="0%" stop-color="#34d399" stop-opacity="0.65"/><stop offset="55%" stop-color="#065f46" stop-opacity="0.28"/><stop offset="100%" stop-color="#070b10"/></radialGradient>
      </defs>
      <rect width="340" height="270" fill="#090e13"/><rect width="340" height="270" fill="url(#cgLantern)"/>
      <!-- 斗篷暗巷商販 -->
      <path d="M88 270 C96 175 120 120 154 106 C192 120 212 175 218 270 Z" fill="#1e293b" stroke="#475569" stroke-width="3"/>
      <path d="M122 108 C126 62 182 62 186 108 Q154 128 122 108 Z" fill="#0f172a" stroke="#64748b" stroke-width="2.5"/>
      <circle cx="144" cy="96" r="4" fill="#34d399"/><circle cx="164" cy="96" r="4" fill="#34d399"/>
      <!-- 幽綠提燈與加速卷軸 -->
      <line x1="230" y1="62" x2="230" y2="112" stroke="#94a3b8" stroke-width="3"/>
      <rect x="216" y="112" width="28" height="42" rx="6" fill="#10b981" stroke="#d1fae5" stroke-width="2.5"/>
      <circle cx="230" cy="133" r="8" fill="#ecfdf5"/>
      <rect x="150" y="176" width="52" height="16" rx="6" fill="#fef3c7" stroke="#d97706" stroke-width="2" transform="rotate(-14 176 184)"/>
    </svg>`;
  }
  if (evId === 'ev_oracle') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs>
        <radialGradient id="cgOracle" cx="50%" cy="44%" r="55%"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.65"/><stop offset="55%" stop-color="#312e81" stop-opacity="0.38"/><stop offset="100%" stop-color="#060812"/></radialGradient>
      </defs>
      <rect width="340" height="270" fill="#070a14"/><rect width="340" height="270" fill="url(#cgOracle)"/>
      <circle cx="170" cy="118" r="76" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="10 7" opacity="0.7"/>
      <circle cx="170" cy="118" r="56" fill="none" stroke="#c084fc" stroke-width="1.8" stroke-dasharray="5 5" opacity="0.7"/>
      <!-- 漂浮晶眼 -->
      <path d="M98 118 Q170 60 242 118 Q170 176 98 118 Z" fill="#0f172a" stroke="#7dd3fc" stroke-width="3.5"/>
      <circle cx="170" cy="118" r="24" fill="#0284c7" stroke="#bae6fd" stroke-width="2.5"/>
      <polygon points="170,101 178,118 170,135 162,118" fill="#fef08a"/>
      <!-- 石碑剪影 -->
      <polygon points="48,270 68,170 92,270" fill="#1e1b4b"/><polygon points="248,270 272,168 294,270" fill="#1e1b4b"/>
    </svg>`;
  }
  if (evId === 'ev_library') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs>
        <linearGradient id="cgBeam" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0%" stop-color="#fef08a" stop-opacity="0.36"/><stop offset="100%" stop-color="#fef08a" stop-opacity="0"/></linearGradient>
      </defs>
      <rect width="340" height="270" fill="#130f0c"/>
      <!-- 左右陰暗書架 -->
      <rect x="14" y="16" width="84" height="254" fill="#271c15" stroke="#443225" stroke-width="3"/>
      <rect x="242" y="16" width="84" height="254" fill="#271c15" stroke="#443225" stroke-width="3"/>
      <g fill="#7c2d12"><rect x="24" y="42" width="14" height="36"/><rect x="42" y="46" width="12" height="32" fill="#1e3a8a"/><rect x="58" y="38" width="16" height="40" fill="#4c1d95"/><rect x="252" y="44" width="14" height="34" fill="#065f46"/><rect x="272" y="38" width="16" height="40" fill="#78350f"/></g>
      <polygon points="90,0 240,0 295,270 45,270" fill="url(#cgBeam)"/>
      <!-- 中央懸浮發光法典 -->
      <g transform="translate(170,148)">
        <path d="M-54 14 Q-26 -8 0 6 Q26 -8 54 14 L46 42 Q22 24 0 36 Q-22 24 -46 42 Z" fill="#fef3c7" stroke="#b45309" stroke-width="3"/>
        <line x1="0" y1="6" x2="0" y2="36" stroke="#92400e" stroke-width="2.5"/>
        <circle cx="0" cy="-22" r="14" fill="rgba(250,204,21,0.35)"/>
        <polygon points="0,-34 8,-22 0,-10 -8,-22" fill="#fde047"/>
      </g>
    </svg>`;
  }
  if (evId === 'ev_shrine') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs>
        <radialGradient id="cgShrine" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#c084fc" stop-opacity="0.6"/><stop offset="55%" stop-color="#4c1d95" stop-opacity="0.3"/><stop offset="100%" stop-color="#090710"/></radialGradient>
      </defs>
      <rect width="340" height="270" fill="#0b0812"/><rect width="340" height="270" fill="url(#cgShrine)"/>
      <!-- 裂開的黑曜石神龕 -->
      <polygon points="170,22 212,72 204,225 136,225 128,72" fill="#18181b" stroke="#a855f7" stroke-width="3"/>
      <path d="M170 44 L158 96 L180 128 L162 184" fill="none" stroke="#f0abfc" stroke-width="4" stroke-linecap="round"/>
      <ellipse cx="170" cy="230" rx="68" ry="14" fill="#2e1065" stroke="#c084fc" stroke-width="2.5"/>
      <g fill="#f0abfc" opacity="0.8">
        <circle cx="122" cy="116" r="3"/><circle cx="224" cy="96" r="3.5"/><circle cx="206" cy="158" r="2.5"/><circle cx="134" cy="168" r="2.5"/>
      </g>
    </svg>`;
  }
  if (evId === 'ev_big_fish') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs><radialGradient id="cgFish" cx="50%" cy="48%" r="58%"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.52"/><stop offset="60%" stop-color="#0f172a" stop-opacity="0.55"/><stop offset="100%" stop-color="#060912"/></radialGradient></defs>
      <rect width="340" height="270" fill="#080d18"/><rect width="340" height="270" fill="url(#cgFish)"/>
      <line x1="88" y1="0" x2="88" y2="112" stroke="#475569" stroke-width="2.5"/><line x1="170" y1="0" x2="170" y2="96" stroke="#475569" stroke-width="2.5"/><line x1="252" y1="0" x2="252" y2="120" stroke="#475569" stroke-width="2.5"/>
      <ellipse cx="88" cy="134" rx="28" ry="20" fill="#15803d" stroke="#86efac" stroke-width="3"/><path d="M80 134 H96 M88 126 V142" stroke="#ecfdf5" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="170" cy="126" r="28" fill="#b45309" stroke="#fde047" stroke-width="3.5"/><circle cx="170" cy="126" r="11" fill="#0f172a" stroke="#fef08a" stroke-width="2"/>
      <rect x="224" y="120" width="56" height="44" rx="7" fill="#312e81" stroke="#c084fc" stroke-width="3"/><line x1="224" y1="138" x2="280" y2="138" stroke="#f0abfc" stroke-width="2.5"/><circle cx="252" cy="138" r="5" fill="#fde047"/>
    </svg>`;
  }
  if (evId === 'ev_golden_idol') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs><radialGradient id="cgIdol" cx="50%" cy="42%" r="54%"><stop offset="0%" stop-color="#facc15" stop-opacity="0.72"/><stop offset="55%" stop-color="#92400e" stop-opacity="0.35"/><stop offset="100%" stop-color="#0a0806"/></radialGradient></defs>
      <rect width="340" height="270" fill="#100c08"/><rect width="340" height="270" fill="url(#cgIdol)"/>
      <polygon points="104,248 236,248 218,176 122,176" fill="#292524" stroke="#78716c" stroke-width="3"/>
      <rect x="116" y="166" width="108" height="14" rx="3" fill="#44403c" stroke="#facc15" stroke-width="2"/>
      <circle cx="170" cy="108" r="42" fill="#eab308" stroke="#fef08a" stroke-width="4"/>
      <circle cx="170" cy="108" r="24" fill="#a16207" stroke="#fde047" stroke-width="2.5"/>
      <path d="M170 66 V84 M170 132 V150 M128 108 H146 M194 108 H212" stroke="#fef9c3" stroke-width="3.5"/>
      <circle cx="160" cy="104" r="4" fill="#ef4444"/><circle cx="180" cy="104" r="4" fill="#ef4444"/>
      <path d="M40 50 L82 92 M300 50 L258 92" stroke="#ef4444" stroke-width="3" stroke-dasharray="6 5" opacity="0.65"/>
    </svg>`;
  }
  if (evId === 'ev_serpent') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs><radialGradient id="cgSerp" cx="50%" cy="46%" r="55%"><stop offset="0%" stop-color="#10b981" stop-opacity="0.58"/><stop offset="58%" stop-color="#064e3b" stop-opacity="0.35"/><stop offset="100%" stop-color="#060b09"/></radialGradient></defs>
      <rect width="340" height="270" fill="#07100c"/><rect width="340" height="270" fill="url(#cgSerp)"/>
      <path d="M56 260 C48 180 120 170 144 126 C166 84 114 54 156 36 C198 18 242 54 220 96 C196 140 264 164 252 260" fill="none" stroke="#10b981" stroke-width="24" stroke-linecap="round"/>
      <path d="M56 260 C48 180 120 170 144 126 C166 84 114 54 156 36 C198 18 242 54 220 96 C196 140 264 164 252 260" fill="none" stroke="#6ee7b7" stroke-width="5" stroke-dasharray="10 10" stroke-linecap="round"/>
      <ellipse cx="176" cy="96" rx="28" ry="20" fill="#065f46" stroke="#34d399" stroke-width="3"/>
      <circle cx="166" cy="92" r="4" fill="#fde047"/><circle cx="186" cy="92" r="4" fill="#fde047"/>
      <path d="M176 116 L176 134 L168 144 M176 134 L184 144" stroke="#f87171" stroke-width="3" fill="none" stroke-linecap="round"/>
      <ellipse cx="170" cy="236" rx="44" ry="14" fill="#eab308" stroke="#fef08a" stroke-width="2.5"/>
    </svg>`;
  }
  if (evId === 'ev_living_wall') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs><radialGradient id="cgWall" cx="50%" cy="50%" r="58%"><stop offset="0%" stop-color="#6366f1" stop-opacity="0.52"/><stop offset="60%" stop-color="#1e1b4b" stop-opacity="0.45"/><stop offset="100%" stop-color="#070812"/></radialGradient></defs>
      <rect width="340" height="270" fill="#0b0c16"/><rect width="340" height="270" fill="url(#cgWall)"/>
      <rect x="24" y="24" width="292" height="222" rx="10" fill="#18181b" stroke="#4f46e5" stroke-width="4"/>
      <g fill="#0f172a" stroke="#818cf8" stroke-width="2.5">
        <ellipse cx="90" cy="135" rx="34" ry="48"/><ellipse cx="170" cy="126" rx="38" ry="54"/><ellipse cx="250" cy="135" rx="34" ry="48"/>
      </g>
      <g fill="#38bdf8"><circle cx="80" cy="124" r="4"/><circle cx="100" cy="124" r="4"/><circle cx="158" cy="114" r="4.5" fill="#fde047"/><circle cx="182" cy="114" r="4.5" fill="#fde047"/><circle cx="240" cy="124" r="4" fill="#f0abfc"/><circle cx="260" cy="124" r="4" fill="#f0abfc"/></g>
      <path d="M78 152 Q90 144 102 152 M154 148 Q170 160 186 148 M238 150 Q250 158 262 150" stroke="#c7d2fe" stroke-width="2.8" fill="none" stroke-linecap="round"/>
    </svg>`;
  }
  if (evId === 'ev_council_ghosts') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs><radialGradient id="cgGhosts" cx="50%" cy="46%" r="55%"><stop offset="0%" stop-color="#e2e8f0" stop-opacity="0.45"/><stop offset="55%" stop-color="#334155" stop-opacity="0.35"/><stop offset="100%" stop-color="#070910"/></radialGradient></defs>
      <rect width="340" height="270" fill="#090c14"/><rect width="340" height="270" fill="url(#cgGhosts)"/>
      <g fill="rgba(226,232,240,0.22)" stroke="#e2e8f0" stroke-width="2.2">
        <path d="M88 232 C84 142 96 106 112 106 C128 106 140 142 136 232 Q112 216 88 232 Z"/>
        <path d="M142 238 C136 124 150 76 170 76 C190 76 204 124 198 238 Q170 218 142 238 Z"/>
        <path d="M204 232 C200 142 212 106 228 106 C244 106 256 142 252 232 Q228 216 204 232 Z"/>
      </g>
      <g fill="#fef08a"><circle cx="106" cy="136" r="3"/><circle cx="118" cy="136" r="3"/><circle cx="163" cy="112" r="4"/><circle cx="177" cy="112" r="4"/><circle cx="222" cy="136" r="3"/><circle cx="234" cy="136" r="3"/></g>
      <ellipse cx="170" cy="242" rx="112" ry="16" fill="rgba(148,163,184,0.2)" stroke="#cbd5e1" stroke-width="2"/>
    </svg>`;
  }
  if (evId === 'ev_vampires') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs><radialGradient id="cgVamp" cx="50%" cy="46%" r="56%"><stop offset="0%" stop-color="#dc2626" stop-opacity="0.62"/><stop offset="55%" stop-color="#450a0a" stop-opacity="0.45"/><stop offset="100%" stop-color="#090507"/></radialGradient></defs>
      <rect width="340" height="270" fill="#100608"/><rect width="340" height="270" fill="url(#cgVamp)"/>
      <path d="M112 260 C118 158 138 112 170 96 C202 112 222 158 228 260 Z" fill="#18181b" stroke="#ef4444" stroke-width="3"/>
      <polygon points="120,136 170,94 220,136 202,158 170,136 138,158" fill="#7f1d1d" stroke="#fca5a5" stroke-width="2"/>
      <circle cx="158" cy="114" r="4.5" fill="#ef4444"/><circle cx="182" cy="114" r="4.5" fill="#ef4444"/>
      <path d="M158 134 L163 146 L168 134 M172 134 L177 146 L182 134" fill="#fef2f2"/>
      <path d="M154 186 Q170 162 186 186 Q170 218 154 186 Z" fill="#dc2626" stroke="#fecaca" stroke-width="2.5"/>
    </svg>`;
  }
  if (evId === 'ev_cursed_tome') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs><radialGradient id="cgTome" cx="50%" cy="48%" r="55%"><stop offset="0%" stop-color="#a855f7" stop-opacity="0.56"/><stop offset="55%" stop-color="#450a0a" stop-opacity="0.4"/><stop offset="100%" stop-color="#09070d"/></radialGradient></defs>
      <rect width="340" height="270" fill="#0d0812"/><rect width="340" height="270" fill="url(#cgTome)"/>
      <rect x="82" y="182" width="176" height="58" rx="6" fill="#27272a" stroke="#52525b" stroke-width="3"/>
      <path d="M74 148 Q122 110 170 132 Q218 110 266 148 L250 186 Q208 164 170 180 Q132 164 90 186 Z" fill="#18181b" stroke="#c084fc" stroke-width="3.2"/>
      <line x1="170" y1="132" x2="170" y2="180" stroke="#ef4444" stroke-width="3"/>
      <circle cx="170" cy="84" r="24" fill="rgba(239,68,68,0.28)" stroke="#f87171" stroke-width="2.5"/>
      <polygon points="170,64 184,84 170,104 156,84" fill="#f0abfc"/>
    </svg>`;
  }
  if (evId === 'ev_jax_lab') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs><radialGradient id="cgJax" cx="50%" cy="48%" r="55%"><stop offset="0%" stop-color="#f97316" stop-opacity="0.62"/><stop offset="55%" stop-color="#7c2d12" stop-opacity="0.35"/><stop offset="100%" stop-color="#0b0806"/></radialGradient></defs>
      <rect width="340" height="270" fill="#110b08"/><rect width="340" height="270" fill="url(#cgJax)"/>
      <rect x="44" y="182" width="252" height="16" rx="4" fill="#334155" stroke="#94a3b8" stroke-width="2.5"/>
      <rect x="78" y="88" width="44" height="94" rx="18" fill="rgba(251,146,60,0.28)" stroke="#fdba74" stroke-width="3"/>
      <rect x="86" y="128" width="28" height="46" rx="10" fill="#f97316"/>
      <rect x="218" y="88" width="44" height="94" rx="18" fill="rgba(56,189,248,0.25)" stroke="#7dd3fc" stroke-width="3"/>
      <rect x="226" y="120" width="28" height="54" rx="10" fill="#0ea5e9"/>
      <g transform="rotate(-28 170 116)">
        <rect x="134" y="102" width="72" height="28" rx="6" fill="#1e293b" stroke="#fde047" stroke-width="3"/>
        <rect x="142" y="108" width="42" height="16" rx="3" fill="#facc15"/>
        <line x1="206" y1="116" x2="236" y2="116" stroke="#f8fafc" stroke-width="4" stroke-linecap="round"/>
      </g>
    </svg>`;
  }
  if (evId === 'ev_mushrooms') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs><radialGradient id="cgMush" cx="50%" cy="54%" r="55%"><stop offset="0%" stop-color="#c084fc" stop-opacity="0.58"/><stop offset="55%" stop-color="#14532d" stop-opacity="0.38"/><stop offset="100%" stop-color="#070a0d"/></radialGradient></defs>
      <rect width="340" height="270" fill="#09100e"/><rect width="340" height="270" fill="url(#cgMush)"/>
      <rect x="150" y="142" width="40" height="92" rx="14" fill="#e2e8f0" stroke="#94a3b8" stroke-width="3"/>
      <path d="M74 152 C74 72 266 72 266 152 Z" fill="#9333ea" stroke="#f0abfc" stroke-width="3.5"/>
      <circle cx="128" cy="116" r="12" fill="#fde047"/><circle cx="176" cy="96" r="14" fill="#38bdf8"/><circle cx="218" cy="124" r="10" fill="#4ade80"/>
      <rect x="76" y="182" width="20" height="52" rx="8" fill="#cbd5e1"/><path d="M46 188 C46 150 126 150 126 188 Z" fill="#0d9488" stroke="#5eead4" stroke-width="2.5"/>
      <rect x="242" y="176" width="22" height="58" rx="8" fill="#cbd5e1"/><path d="M214 184 C214 146 292 146 292 184 Z" fill="#db2777" stroke="#f9a8d4" stroke-width="2.5"/>
    </svg>`;
  }
  if (evId === 'ev_sensory_stone') {
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs><radialGradient id="cgStone" cx="50%" cy="46%" r="56%"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.56"/><stop offset="52%" stop-color="#7e22ce" stop-opacity="0.35"/><stop offset="100%" stop-color="#070810"/></radialGradient></defs>
      <rect width="340" height="270" fill="#090a14"/><rect width="340" height="270" fill="url(#cgStone)"/>
      <polygon points="170,22 224,62 214,234 126,234 116,62" fill="#0f172a" stroke="#38bdf8" stroke-width="3.5"/>
      <polygon points="170,42 204,72 198,216 142,216 136,72" fill="#1e1b4b" stroke="#c084fc" stroke-width="2"/>
      <path d="M170 68 L186 122 L170 184 L154 122 Z" fill="#fef08a" stroke="#f59e0b" stroke-width="2.2"/>
      <circle cx="88" cy="108" r="18" fill="none" stroke="#f43f5e" stroke-width="3"/><circle cx="252" cy="108" r="18" fill="none" stroke="#38bdf8" stroke-width="3"/>
      <ellipse cx="170" cy="238" rx="84" ry="14" fill="rgba(56,189,248,0.2)" stroke="#7dd3fc" stroke-width="2"/>
    </svg>`;
  }
  if (evId && evId.startsWith('ev_hc_')) {
    const hcVisuals = {
      ev_hc_fountain:        { c1: '#38bdf8', c2: '#1e3a5f', ico: '⛲', sub: 'FOUNTAIN' },
      ev_hc_tavern:          { c1: '#f59e0b', c2: '#7c2d12', ico: '🍺', sub: 'TAVERN' },
      ev_hc_clocktower:      { c1: '#eab308', c2: '#422006', ico: '🕰️', sub: 'CLOCKTOWER' },
      ev_hc_market:          { c1: '#fb923c', c2: '#5c2614', ico: '🎪', sub: 'MARKET' },
      ev_hc_cathedral:       { c1: '#e9d5ff', c2: '#4c1d95', ico: '⛪', sub: 'CATHEDRAL' },
      ev_hc_theater:         { c1: '#f43f5e', c2: '#4c0519', ico: '🎭', sub: 'THEATER' },
      ev_hc_foundry:         { c1: '#f97316', c2: '#431407', ico: '🔥', sub: 'FOUNDRY' },
      ev_hc_alley_duel:      { c1: '#94a3b8', c2: '#1e293b', ico: '⚔️', sub: 'ALLEY' },
      ev_hc_apothecary:      { c1: '#34d399', c2: '#064e3b', ico: '⚗️', sub: 'APOTHECARY' },
      ev_hc_bazaar_mirror:   { c1: '#c084fc', c2: '#3b0764', ico: '🔮', sub: 'MIRROR' },
      ev_hc_beggar:          { c1: '#fcd34d', c2: '#3f2e18', ico: '🪕', sub: 'BARD' },
      ev_hc_archives:        { c1: '#fde68a', c2: '#451a03', ico: '📜', sub: 'ARCHIVES' },
      ev_hc_sewer_gate:      { c1: '#fb7185', c2: '#310a1e', ico: '🚪', sub: 'ABYSS GATE' },
      ev_hc_guild_trial:     { c1: '#ef4444', c2: '#450a0a', ico: '🩸', sub: 'GUILD' },
      ev_hc_noble_banquet:   { c1: '#facc15', c2: '#4c1d3d', ico: '🍷', sub: 'BANQUET' },
      ev_hc_street_chemist:  { c1: '#fb923c', c2: '#431407', ico: '💉', sub: 'CHEMIST' },
      ev_hc_bell_foundry:    { c1: '#e2e8f0', c2: '#334155', ico: '👻', sub: 'SANCTUM' },
      ev_hc_night_guild:     { c1: '#dc2626', c2: '#2b0710', ico: '🌙', sub: 'CRIMSON' },
      ev_hc_forbidden_vault: { c1: '#e879f9', c2: '#2e1065', ico: '📕', sub: 'VAULT' },
      ev_hc_plaza_statue:    { c1: '#fde047', c2: '#334155', ico: '🗽', sub: 'STATUE' },
      ev_hc_moss_cellar:     { c1: '#a855f7', c2: '#14532d', ico: '🍄', sub: 'CELLAR' }
    };
    const v = hcVisuals[evId] || { c1: '#f59e0b', c2: '#312e4a', ico: '🏰', sub: 'CAPITAL' };
    return `<svg viewBox="0 0 340 270" width="100%" height="100%">
      <defs>
        <radialGradient id="cgHcGlow" cx="50%" cy="46%" r="58%">
          <stop offset="0%" stop-color="${v.c1}" stop-opacity="0.55"/>
          <stop offset="56%" stop-color="${v.c2}" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="#0b0812"/>
        </radialGradient>
      </defs>
      <rect width="340" height="270" fill="#0d0914"/>
      <rect width="340" height="270" fill="url(#cgHcGlow)"/>
      <!-- 哥德拱廊與城邦尖塔剪影 -->
      <path d="M0 206 H340 V270 H0 Z" fill="#181221" stroke="${v.c1}" stroke-opacity="0.35" stroke-width="2"/>
      <path d="M24 206 V86 Q60 44 96 86 V206 M244 206 V86 Q280 44 316 86 V206" fill="#140f1d" stroke="${v.c1}" stroke-opacity="0.4" stroke-width="2.5"/>
      <path d="M116 206 V68 L170 22 L224 68 V206 Z" fill="#171124" stroke="${v.c1}" stroke-width="3" stroke-opacity="0.7"/>
      <circle cx="170" cy="126" r="46" fill="rgba(12,8,20,0.78)" stroke="${v.c1}" stroke-width="3"/>
      <circle cx="170" cy="126" r="36" fill="none" stroke="${v.c1}" stroke-opacity="0.45" stroke-width="1.5" stroke-dasharray="6 4"/>
      <text x="170" y="144" text-anchor="middle" font-size="44">${v.ico}</text>
      <text x="170" y="242" text-anchor="middle" font-size="11" font-weight="900" letter-spacing="4" fill="${v.c1}" opacity="0.72" font-family="serif">${v.sub}</text>
    </svg>`;
  }
  // ev_shadow_duel
  return `<svg viewBox="0 0 340 270" width="100%" height="100%">
    <defs>
      <radialGradient id="cgMirror" cx="50%" cy="48%" r="54%"><stop offset="0%" stop-color="#a855f7" stop-opacity="0.55"/><stop offset="60%" stop-color="#1e1b4b" stop-opacity="0.45"/><stop offset="100%" stop-color="#07080f"/></radialGradient>
    </defs>
    <rect width="340" height="270" fill="#090a12"/><rect width="340" height="270" fill="url(#cgMirror)"/>
    <!-- 巨型裂紋古鏡 -->
    <ellipse cx="170" cy="136" rx="96" ry="112" fill="#1e1b4b" stroke="#ca8a04" stroke-width="7"/>
    <ellipse cx="170" cy="136" rx="84" ry="100" fill="#0f172a" stroke="#7dd3fc" stroke-width="2" opacity="0.9"/>
    <!-- 鏡中幻影劍士 -->
    <path d="M138 220 L152 130 L188 130 L202 220 Z" fill="#581c87" stroke="#e879f9" stroke-width="2.2"/>
    <polygon points="170,76 192,102 170,128 148,102" fill="#3b0764" stroke="#f0abfc" stroke-width="2.5"/>
    <circle cx="163" cy="100" r="3.5" fill="#fde047"/><circle cx="177" cy="100" r="3.5" fill="#fde047"/>
    <path d="M188 152 L244 76 L249 82 L196 158 Z" fill="#fef08a" stroke="#f59e0b" stroke-width="2"/>
    <path d="M108 82 L145 118 M218 164 L244 198" stroke="rgba(255,255,255,0.28)" stroke-width="2"/>
  </svg>`;
}
)SVGJS";
}

void writeEngineJS(std::ofstream& out) {
    out << R"JS(
// ==================== 全域狀態與 SL 存檔鍵 ====================
const SAVE_KEY = 'crypto_spire_sl_save_v2';
const SEALED_AES_SAVE_KEY = 'crypto_spire_sl_save_sealed_aes';
const ASC_KEY = 'crypto_spire_ascension_v1';
const DREAD_KEY = 'crypto_spire_dread_v1';
const ENDING_KEY = 'crypto_spire_ending_v1';
const MAX_ASCENSION_LEVEL = 5;
const SEALED_HERO = 'AES';
const SEALED_HERO_MESSAGE = 'AES 矩陣師目前處於封印，開放時間待定。';
const HAND_LIMIT = 10;
const ACT_NAMES = { 1: '密文迴廊', 2: '終焉', 3: '???' };
const ACT1_CORRIDOR_BOSSES = ['en_boss', 'en_boss_mitm', 'en_boss_ddos'];
const ACT1_HUMAN_CITY_BOSSES = ['en_hc_boss_inquisitor', 'en_hc_boss_automaton', 'en_hc_boss_twin_sun'];
const ALL_ACT1_BOSSES = [...ACT1_CORRIDOR_BOSSES, ...ACT1_HUMAN_CITY_BOSSES];
function getActDisplayName(act = (G ? G.act : 1)) {
  if (act === 1) return (G && G.act1Variant === 'human_city') ? '人類之都' : '密文迴廊';
  return ACT_NAMES[act] || '密文迴廊';
}
const UNKNOWN_ROOM_WEIGHTS = { enemy: 10, treasure: 2, shop: 3 };
const EVENT_MIN_FLOOR = {
  ev_black_poodle: 4, ev_face_fear: 8,
  ev_oracle: 4, ev_shrine: 4, ev_shadow_duel: 5,
  ev_council_ghosts: 5, ev_vampires: 5, ev_cursed_tome: 5, ev_sensory_stone: 4,
  ev_hc_sewer_gate: 8, ev_hc_archives: 4, ev_hc_bazaar_mirror: 4, ev_hc_alley_duel: 5,
  ev_hc_bell_foundry: 5, ev_hc_night_guild: 5, ev_hc_forbidden_vault: 5, ev_hc_plaza_statue: 4
};
const ASCENSION_RULES = {
  1: { name: '進階之災', desc: '每場戰鬥開始時，在抽牌堆塞入 1 張詛咒牌【進階之災】，地圖上的精英房間增加。' },
  2: { name: '財源緊縮', desc: '戰鬥、寶箱與事件獲得的金幣減少 20%，且藥水欄位由 3 減少為 2。' },
  3: { name: '貧乏',     desc: '稀有卡牌更少，角色以 80% 生命值開始旅程。' },
  4: { name: '強勁攻勢', desc: '所有敵人變得更強。' },
  5: { name: '雙重首領', desc: '塔頂需連續擊敗兩位不同的首領。' }
};
let previewHeroId = null;
let selectedAscension = 0;
let dreadEnabled = false;
let endingEnabled = false;
let towerEpilogueDoneFn = null;
let G = null;
let timerHandle = null;
let modalMandatory = false;
let resolveCombatCardChoice = null;
let isBusy = false;
let actionToken = 0;
let activeDrag = null;
let currentScreenId = 'scr-home';

const FAST_MODE_KEY = 'crypto_spire_fast_mode_v1';
let fastModeEnabled = false;
try { fastModeEnabled = localStorage.getItem(FAST_MODE_KEY) === '1'; } catch (e) {}
function syncFastModeUI() {
  if (document.body) document.body.classList.toggle('fast-mode', fastModeEnabled);
  const btn = document.getElementById('btn-set-fast');
  if (btn) btn.textContent = fastModeEnabled ? '⚡ 極速戰鬥：開啟' : '⚡ 極速戰鬥：關閉';
}
function toggleFastMode() {
  fastModeEnabled = !fastModeEnabled;
  try { localStorage.setItem(FAST_MODE_KEY, fastModeEnabled ? '1' : '0'); } catch (e) {}
  syncFastModeUI();
}
const sleep = ms => new Promise(res => setTimeout(res, ms));
const animSleep = ms => sleep(fastModeEnabled ? Math.max(25, Math.round(ms * 0.48)) : ms);
const deepClone = obj => JSON.parse(JSON.stringify(obj));

function createSeededRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return function() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rngFn = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rngFn() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Keep retired cards loadable by ID for existing saves.
const RETIRED_CARD_IDS = new Set([
  'tdes_u_pgp', 'tdes_u_cbc', 'tdes_u_phantom_blow', 'tdes_u_key_refund',
  'tdes_u_chain_guard', 'tdes_u_forge_debris', 'tdes_u_crucible', 'tdes_u_heat_sink',
  'tdes_r_3key', 'tdes_r_gatekeeper', 'tdes_r_restart', 'tdes_r_cindershell',
  'tdes_c_iron_wave', 'tdes_c_layer_cut', 'tdes_c_baffle', 'tdes_c_ash_cover',
  'des_r_final_flip', 'des_u_flip_guard', 'tdes_r_blackslag', 'tdes_u_counterseal', 'tdes_u_sacrifice'
]);

function availableCardTemplates() {
  return Object.values(GAME_DATA.cards).filter(card => !RETIRED_CARD_IDS.has(card.id));
}

function cloneCard(cardId, up = false) {
  const c = Object.assign({}, GAME_DATA.cards[cardId], { uid: Math.random().toString(36).slice(2), upgraded: false });
  if (up) upgradeCardObj(c);
  return c;
}

function prepareAcquiredCard(card) {
  if (G.relics.includes('rel_brave_proof')) upgradeCardObj(card);
  return card;
}

function addCardToDeck(card) {
  prepareAcquiredCard(card);
  G.deck.push(card);
  markCardsSeen([card.id]);
  return card;
}

function restoreDeckCard(saved) {
  const base = GAME_DATA.cards[saved.id];
  if (!base) return deepClone(saved);
  const card = { ...base, uid: saved.uid, upgraded: false };
  if (saved.upgraded) upgradeCardObj(card);
  if (typeof saved.ritualBonus === 'number' && saved.ritualBonus > 0) {
    card.ritualBonus = saved.ritualBonus;
    card.damage += saved.ritualBonus;
    card.desc = card.desc.replace(/(\d+)(\s*點?傷害)/, `${card.damage}$2`);
  }
  return card;
}

function upgradeCardObj(c) {
  if (c.upgraded || c.type === 'status' || c.type === 'curse') return;
  c.upgraded = true;
  c.name += '+';
  // 專屬卡牌鍛造強化表（支援減費、提升易傷/虛弱層數、增加抽牌與能量等多元鍛造）
  const specMap = {
    // === 減費型鍛造 ===
    des_u_pc2:        { cost: -1 },
    des_u_parity:     { cost: -1 },
    des_u_stance_flow:{ cost: -1 },
    des_r_mirror:     { cost: -1 },
    des_r_overdrive:  { cost: -1 },
    des_r_blade_form: { cost: -1 },
    tdes_enc:         { dmg: 3 },
    tdes_ede:         { weak: 1, draw: 1 },
    tdes_u_pgp:       { cost: -1 },
    tdes_u_cbc:       { cost: -1 },
    tdes_u_void_armor:{ cost: -1 },
    tdes_u_dark_draw: { cost: -1 },
    tdes_u_fortify:   { cost: -1 },
    tdes_r_eternal:   { innate: true },
    tdes_c_guard:     { blk: 3 },
    tdes_c_burn_shield:{ blk: 3 },
    tdes_c_cycle_step:{ blk: 3 },
    tdes_u_mitm:      { blk: 3 },
    tdes_u_sacrifice: { blk: 4 },
    tdes_r_void_bastion:{ blk: 4, draw: 1 },
    tdes_r_soul_pyre:  { dmg: 2 },
    aes_u_128:        { cost: -1 },
    aes_u_dual_34:    { cost: -1 },
    aes_u_cascade:    { cost: -1 },
    aes_u_mana_flux:  { cost: -1 },
    aes_r_expand:     { cost: -1 },
    aes_r_full_round: { cost: -1 },
    aes_r_archmage:   { cost: -1 },
    uni_u_dh:         { cost: -1 },
    uni_u_mind_blast: { cost: -1 },
    uni_r_apotheosis: { cost: -1 },
    uni_r_phantom_cloak:{ cost: -1 },
    // === 減益層數強化（易傷 / 虛弱 +1 層） ===
    des_ebox:         { dmg: 2, vuln: 1 },
    des_c_sweep:      { dmg: 2, vuln: 1 },
    des_c_brace:      { blk: 1, weak: 1 },
    des_u_cripple:    { dmg: 2, vuln: 1, weak: 1 },
    des_r_sbox8:      { dmg: 1, weak: 1 },
    tdes_c_bash:      { dmg: 2, weak: 1 },
    tdes_c_taunt:     { blk: 2, weak: 1 },
    tdes_u_rev:       { blk: 2, weak: 1 },
    tdes_u_ghost_flame:{ dmg: 3, weak: 1 },
    tdes_r_triple:    { dmg: 1, vuln: 1 },
    aes_shift:        { blk: 1, weak: 1 },
    aes_mix:          { dmg: 2, vuln: 1 },
    aes_c_col:        { dmg: 2, vuln: 1 },
    aes_c_lock:       { blk: 1, vuln: 1 },
    aes_u_overload:   { dmg: 2, weak: 1 },
    uni_r_rsa:        { dmg: 3, vuln: 1, weak: 1 },
    uni_r_otp:        { draw: 1, vuln: 1, weak: 1 },
    // === 抽牌 / 能量強化 ===
    des_swap:         { blk: 1, draw: 1 },
    des_c_shift:      { draw: 1 },
    des_c_pommel:     { dmg: 2, draw: 1 },
    des_u_pc1:        { blk: 2, draw: 1 },
    des_u_flaring:    { desc: '下張攻擊傷害 +9。' },
    des_u_bloodrush:  { draw: 1, energy: 1 },
    tdes_k2:          { draw: 1 },
    tdes_c_compat:    { dmg: 2, draw: 1 },
    aes_c_row:        { blk: 1, draw: 1 },
    aes_c_pulse:      { dmg: 1, draw: 1 },
    aes_c_scan:       { draw: 1 },
    aes_u_fast:       { blk: 1, draw: 1 },
    aes_r_256:        { blk: 2, draw: 1 },
    aes_r_final:      { dmg: 3, draw: 1 },
    uni_c_sig:        { blk: 1, draw: 1 },
    uni_c_pad:        { blk: 1, draw: 1 },
    uni_c_dart:       { dmg: 2, vuln: 1 },
    uni_c_bandage:    { blk: 3 },
    uni_u_panacea:    { draw: 1 },
    uni_u_rc4:        { draw: 1, energy: 1 },
    tdes_u_focus:      { draw: 1 },
    tdes_u_contract:   { draw: 1 },
    tdes_u_omniscience:{ innate: true, desc: '每當你消耗 1 張牌，抽 1 張牌。固有。' },
    tdes_u_no_pain:    { desc: '每當你消耗 1 張牌，獲得 4 點格擋。' },
    tdes_u_body_slam:  { cost: -1 },
    tdes_u_tamper:     { desc: '消耗手牌中所有非攻擊牌。每消耗 1 張牌，獲得 6 點格擋。' },
    tdes_u_steady:     { blk: 3 },
    tdes_u_blood:      { energy: 1 },
    des_u_overload:    { cost: -1, desc: '每對敵人施加易傷時，抽 1 張牌並獲得 5 點格擋。' },
    tdes_u_exploit_weakness: { cost: -1 },
    tdes_u_press_opening: { vuln: 1, weak: 1 },
    des_u_end_process: { vuln: 1 },
    tdes_r_corrupt_strike: { cost: -1 },
    tdes_r_ash_burst:  { desc: '造成 6 點傷害，消耗堆每張牌追加 5 點傷害。' },
    tdes_c_otp_key:    { cost: -1, vuln: 1 },
    tdes_c_cleave:     { dmg: 2, vuln: 1 },
    tdes_c_sequence:   { weak: 1 },
    tdes_c_firewall:   { blk: 1, weak: 1 },
    uni_u_draw_sword:  { dmg: 3 },
    uni_u_clever_plan: { blk: 3 },
    tdes_r_rebirth:    { cost: -1, ethereal: false, desc: '選擇至多 2 張消耗牌堆的牌加入手牌，並抽 1 張牌。消耗。' },
    tdes_r_leaker:     { draw: 2 },
    tdes_r_barricade:  { cost: -1 },
    tdes_r_block_power:{ desc: '每次獲得格擋時，對隨機敵人造成 8 點傷害。' },
    uni_r_bookworm:    { cost: -1, dmg: 4 },
    evc_apparition:   { ethereal: false, desc: '獲得 1 層無實體。消耗。' },
    evc_bite:         { dmg: 2, desc: '造成 9 點傷害，回復 3 點生命。' },
    evc_jax:          { desc: '失去 3 點生命，獲得 3 點力量。' },
    evc_ritual_dagger:{ ritualUpgrade: true }
  };
  const spec = specMap[c.id];
  if (spec) {
    if (spec.cost) c.cost = Math.max(0, c.cost + spec.cost);
    if (spec.ethereal === false) c.ethereal = false;
    if (spec.innate) c.innate = true;
    if (spec.dmg) {
      c.damage += spec.dmg;
      c.desc = c.desc.replace(/(\d+)(\s*點?傷害)/, `${c.damage}$2`);
    }
    if (spec.blk) {
      c.block += spec.blk;
      c.desc = c.desc.replace(/(\d+)(\s*點?格擋)/, `${c.block}$2`);
    }
    if (spec.draw) {
      c.draw += spec.draw;
      c.desc = c.desc.replace(/抽\s*(\d+)/, `抽 ${c.draw}`);
    }
    if (spec.energy) {
      c.energyGain += spec.energy;
      c.desc = c.desc.replace(/(\d+)(\s*點?能量)/, `${c.energyGain}$2`);
    }
    if (spec.vuln) {
      c.vuln += spec.vuln;
      c.desc = c.desc.replace(/(\d+)(\s*層?易傷)/, `${c.vuln}$2`);
    }
    if (spec.weak) {
      c.weak += spec.weak;
      c.desc = c.desc.replace(/(\d+)(\s*層?虛弱)/, `${c.weak}$2`);
    }
    if (spec.ritualUpgrade) c.desc = c.desc.replace('永久增加 3 點傷害', '永久增加 5 點傷害');
    if (spec.desc) c.desc = spec.desc;
    return;
  }
  let buffed = false;
  if (c.damage > 0) {
    c.damage += (c.hits > 1 ? 1 : 3);
    c.desc = c.desc.replace(/(\d+)(\s*點?傷害)/, `${c.damage}$2`);
    buffed = true;
  }
  if (c.block > 0) {
    c.block += (c.cost >= 2 ? 3 : 2);
    c.desc = c.desc.replace(/(\d+)(\s*點?格擋)/, `${c.block}$2`);
    buffed = true;
  }
  if (!buffed && c.cost > 0) { c.cost -= 1; buffed = true; }
  if (!buffed && c.draw > 0) {
    c.draw += 1;
    c.desc = c.desc.replace(/抽\s*(\d+)/, `抽 ${c.draw}`);
  }
}

function showScreen(id) {
  const prevId = currentScreenId;
  currentScreenId = id;
  const intro = document.getElementById('act-intro');
  if (intro.classList.contains('show')) {
    intro.classList.remove('show');
    intro.setAttribute('aria-hidden', 'true');
  }
  if (id !== 'scr-combat') document.querySelectorAll('.lee-cinematic').forEach(effect => effect.remove());
  if (typeof hideInfoPopup === 'function') hideInfoPopup();
  if (typeof hideEventCardHoverPreview === 'function') hideEventCardHoverPreview();
  if (typeof closePotionMenu === 'function') closePotionMenu();
  if (typeof cancelPotionTarget === 'function') cancelPotionTarget();
  const targetEl = document.getElementById(id);
  if (prevId !== id || !targetEl.classList.contains('active')) {
    document.querySelectorAll('.screen.active').forEach(s => { if (s !== targetEl) s.classList.remove('active'); });
    targetEl.classList.add('active');
  }
  if (typeof updateFullscreenUI === 'function') updateFullscreenUI();
  if (typeof syncDungeonBackdrops === 'function') syncDungeonBackdrops();
  if (typeof syncBgmForScreen === 'function') syncBgmForScreen(id);
  if (id === 'scr-home' && typeof refreshHomeSplash === 'function') refreshHomeSplash();
  if (id === 'scr-shop' && typeof fitShopCarpet === 'function') requestAnimationFrame(fitShopCarpet);
}

function flashSavedNotice() {
  const el = document.getElementById('tb-saved');
  if (!el) return;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2200);
}

// ==================== SL 樓層快照存取機制 ====================
function saveFloorSnapshot(phase, roomData = null) {
  if (!G || G.tutorial) return;
  const elapsedSec = Math.floor((Date.now() - G.startTime) / 1000) + (G.savedElapsedSec || 0);
  const snap = {
    version: 2,
    phase,
    roomData: roomData ? deepClone(roomData) : null,
    hero: deepClone(G.hero),
    hp: G.hp,
    maxHp: G.maxHp,
    gold: G.gold,
    floor: G.floor,
    deck: deepClone(G.deck),
    relics: deepClone(G.relics),
    potions: deepClone(G.potions || [null, null, null]),
    potionChance: (typeof G.potionChance === 'number') ? G.potionChance : 40,
    cardRareOffset: G.cardRareOffset ?? -5,
    unknownOdds: { ...G.unknownOdds },
    lastRoomType: G.lastRoomType || null,
    shopRemoveCount: G.shopRemoveCount || 0,
    ascension: G.ascension || 0,
    dreadMode: !!G.dreadMode,
    endingMode: !!G.endingMode,
    act3BossPair: Array.isArray(G.act3BossPair) ? [...G.act3BossPair] : null,
    wangWepDebt: !!G.wangWepDebt,
    wangPotionSlots: G.wangPotionSlots || 0,
    bathVisits: G.bathVisits || 0,
    act: G.act || 1,
    act1Variant: G.act1Variant || 'corridor',
    act1BossId: G.act1BossId || 'en_boss',
    act1Boss2Id: G.act1Boss2Id || 'en_boss_mitm',
    incenseCount: G.incenseCount || 0,
    lamentCharges: G.lamentCharges,
    map: deepClone(G.map),
    currentNodeId: G.currentNodeId,
    usedEvents: deepClone(G.usedEvents),
    battlesWon: G.battlesWon,
    elitesDefeated: G.elitesDefeated || 0,
    bossesDefeated: G.bossesDefeated || 0,
    normalFightCount: G.normalFightCount,
    lastEasyKey: G.lastEasyKey,
    lastHardKey: G.lastHardKey,
    lastEliteId: G.lastEliteId,
    savedElapsedSec: elapsedSec
  };
  G.floorSnapshot = snap;
  try {
    const previous = localStorage.getItem(SAVE_KEY);
    if (previous && G.floor === 0 && phase === 'neow') {
      let previousHero;
      try { previousHero = JSON.parse(previous)?.hero?.id; } catch (e) {}
      if (previousHero === SEALED_HERO) localStorage.setItem(SEALED_AES_SAVE_KEY, previous);
    }
    localStorage.setItem(SAVE_KEY, JSON.stringify(snap));
    flashSavedNotice();
  } catch (e) {}
}

function clearSaveData() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
}

function refreshContinueButton() {
  const btn = document.getElementById('home-btn-continue');
  const meta = document.getElementById('home-save-meta');
  if (!btn) return;
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) { btn.style.display = 'none'; return; }
    const snap = JSON.parse(raw);
    if (!snap || !snap.hero) { btn.style.display = 'none'; return; }
    btn.disabled = snap.hero.id === SEALED_HERO;
    if (btn.disabled) {
      meta.textContent = '🔒 AES 矩陣師存檔 · 角色封印中';
      btn.style.display = 'flex';
      return;
    }
    const flTxt = (snap.act === 3)
      ? `終幕 第 ${snap.floor}/${snap.map.totalFloors} 層`
      : (snap.act === 2)
      ? `終焉 第 ${snap.floor}/${shouldExtendTrialMap(snap) ? 4 : snap.map.totalFloors} 層`
      : `第 ${snap.floor}/${snap.hero.mapFloors} 層`;
    const modeTag = snap.endingMode ? ' · 🌌 結局' : (snap.dreadMode ? ' · 👁️ 恐懼模式' : (snap.ascension > 0 ? ` · 🔥 A${snap.ascension}` : ''));
    meta.textContent = `${snap.hero.name}${modeTag} · ${flTxt} · ❤️ ${snap.hp}/${snap.maxHp}`;
    btn.style.display = 'flex';
  } catch (e) {
    btn.style.display = 'none';
  }
}

function loadSavedGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const snap = JSON.parse(raw);
    if (snap?.hero?.id === SEALED_HERO) {
      showFsToast(SEALED_HERO_MESSAGE);
      return;
    }
    actionToken++;
    isBusy = false;
    cancelCardDrag();
    closeCardModal();
    closeSettingsModal();
    closeCompendiumModal();
    closePotionMenu();
    cancelPotionTarget();
    document.getElementById('map-overlay').classList.remove('open');

    const wangPotionSlots = snap.wangPotionSlots ?? (snap.relics.includes('rel_wang_vault') ? 6 : 0);
    G = {
      hero: deepClone(snap.hero),
      wangPotionSlots,
      hp: snap.hp,
      maxHp: snap.maxHp,
      gold: snap.gold,
      floor: snap.floor,
      deck: snap.deck.map(restoreDeckCard),
      relics: deepClone(snap.relics),
      potions: (() => {
        const cap = potionCapacity({ ...snap, wangPotionSlots });
        const arr = [];
        for (let i = 0; i < cap; i++) arr.push(Array.isArray(snap.potions) ? (snap.potions[i] || null) : null);
        return arr;
      })(),
      potionChance: (typeof snap.potionChance === 'number') ? snap.potionChance : 40,
      cardRareOffset: snap.cardRareOffset ?? -5,
      unknownOdds: { ...UNKNOWN_ROOM_WEIGHTS, ...snap.unknownOdds },
      lastRoomType: snap.lastRoomType ?? snap.map?.nodes[snap.currentNodeId]?.type ?? null,
      shopRemoveCount: snap.shopRemoveCount || 0,
      ascension: Math.min(MAX_ASCENSION_LEVEL, snap.ascension || 0),
      dreadMode: !!snap.dreadMode,
      endingMode: !!snap.endingMode,
      act3BossPair: Array.isArray(snap.act3BossPair) ? [...snap.act3BossPair] : null,
      wangWepDebt: !!snap.wangWepDebt,
      bathVisits: snap.bathVisits || 0,
      act: snap.act || 1,
      act1Variant: snap.act1Variant || 'corridor',
      act1BossId: snap.act1BossId || 'en_boss',
      act1Boss2Id: snap.act1Boss2Id || (snap.act1Variant === 'human_city' ? ACT1_HUMAN_CITY_BOSSES : ACT1_CORRIDOR_BOSSES).find(x => x !== (snap.act1BossId || 'en_boss')),
      incenseCount: snap.incenseCount || 0,
      lamentCharges: snap.lamentCharges || 0,
      map: restoreRunMap(snap),
      currentNodeId: snap.currentNodeId,
      usedEvents: deepClone(snap.usedEvents || []),
      battlesWon: snap.battlesWon || 0,
      elitesDefeated: snap.elitesDefeated || 0,
      bossesDefeated: snap.bossesDefeated || 0,
      normalFightCount: snap.normalFightCount || 0,
      lastEasyKey: snap.lastEasyKey || null,
      lastHardKey: snap.lastHardKey || null,
      lastEliteId: snap.lastEliteId || null,
      savedElapsedSec: snap.savedElapsedSec || 0,
      startTime: Date.now(),
      combat: null,
      lootState: null,
      floorSnapshot: deepClone(snap)
    };

    document.getElementById('sts-topbar').classList.add('show');
    document.getElementById('sts-relic-bar').classList.add('show');
    markCardsSeen(G.deck.map(c => c.id));
    markRelicsSeen(G.relics);
    markPotionsSeen(G.potions.filter(Boolean));
    if (timerHandle) clearInterval(timerHandle);
    timerHandle = setInterval(updateTimer, 1000);
    updateTimer();
    updateTopBar();

    // 精準還原至該樓層剛進入時的狀態 (SL 機制)
    if (snap.phase === 'neow') {
      G.neowOptions = snap.roomData ? deepClone(snap.roomData.options) : rollNeowOptions();
      openNeowIntro();
    } else if (snap.phase === 'act2_intro') {
      showSecondActIntro();
    } else if (snap.phase === 'act3_lee_farewell') {
      playAct3LeeFarewell();
    } else if (snap.phase === 'act3_intro') {
      showFinalActIntro();
    } else if (snap.phase === 'wang') {
      openWangIntro();
    } else if (snap.phase === 'neow_done') {
      openNeowIntro();
      renderNeowFarewell(snap.roomData?.message);
    } else if (snap.phase === 'combat' && snap.roomData) {
      startCombatFromSnapshot(snap.roomData);
    } else if (snap.phase === 'loot' && snap.roomData) {
      const loot = deepClone(snap.roomData);
      loot.battle ??= loot.items.some(item => item.type === 'card_choice');
      openLootScreen(loot, false);
    } else if (snap.phase === 'chest' && snap.roomData) {
      openChestRoom(deepClone(snap.roomData), false);
    } else if (snap.phase === 'rest') {
      showScreen('scr-rest');
    } else if (snap.phase === 'shop' && snap.roomData) {
      openShopFromData(deepClone(snap.roomData), false);
    } else if (snap.phase === 'event' && snap.roomData) {
      openEventFromId(snap.roomData.eventId, false, snap.roomData.eventSeed);
    } else if (snap.phase === 'epilogue') {
      playTowerKnockdown();
    } else {
      G._returnBattleLoot = snap.roomData?.battleLoot || null;
      if (snap.roomData && snap.roomData.shopData) {
        G._shopData = deepClone(snap.roomData.shopData);
      }
      openMainMap(false);
    }
  } catch (e) {
    clearSaveData();
    refreshContinueButton();
  }
}

// ==================== 背景音樂 (BGM) 管理與響度平衡系統 ====================
const BGM_VOL_KEY = 'crypto_spire_bgm_vol_v1';
const BGM_MUTE_KEY = 'crypto_spire_bgm_mute_v1';
// 經實測 RMS 響度平衡（統一控制於舒適區間約 -16.2 ~ -17.3 dBFS，高頻失真搖滾額外柔和收斂避免過吵）：
// - title  (bgm_title.mp3):  RMS -15.60 dB (P75 -14.61 dB) -> gain 0.88 (-1.11 dB) => -16.71 dB
// - normal (bgm_normal.mp3): RMS -11.53 dB (P75  -8.32 dB) -> gain 0.58 (-4.73 dB) => -16.26 dB
// - battle (bgm_battle.mp3): RMS -14.84 dB (P75 -14.02 dB) -> gain 0.85 (-1.41 dB) => -16.25 dB
// - elite        (bgm_elite.mp3):        RMS -12.01 dB (P75 -11.25 dB) -> gain 0.56 (-5.04 dB) => -17.05 dB
// - elite_poodle (bgm_black_poodle.mp3): RMS -11.92 dB -> gain 0.54 (-5.35 dB) => -17.27 dB
// - boss_ddos     (bgm_boss.mp3):          RMS -10.39 dB (P75  -9.88 dB) -> gain 0.45 (-6.94 dB) => -17.33 dB
// - boss_colossus (bgm_boss_colossus.mp3): RMS -13.52 dB (P75 -12.85 dB) -> gain 0.65 (-3.74 dB) => -17.26 dB
// - boss_mitm     (bgm_boss_mitm.mp3):     RMS -11.24 dB (P75 -10.77 dB) -> gain 0.50 (-6.02 dB) => -17.26 dB
// - boss_lee      (bgm_boss_lee.mp3):      RMS -12.45 dB (P75 -11.09 dB) -> gain 0.59 (-4.58 dB) => -17.03 dB
// - boss_wang     (bgm_boss_wang.mp3):     RMS -15.31 dB -> gain 0.82 (-1.72 dB) => -17.03 dB
const BGM_TRACKS = {
  title:         { src: 'assets/bgm/bgm_title.mp3',         gain: 0.88, restartOnSwitch: false },
  normal:        { src: 'assets/bgm/bgm_normal.mp3',        gain: 0.58, restartOnSwitch: false },
  battle:        { src: 'assets/bgm/bgm_battle.mp3',        gain: 0.85, restartOnSwitch: true  },
  elite:         { src: 'assets/bgm/bgm_elite.mp3',         gain: 0.56, restartOnSwitch: true  },
  elite_poodle:  { src: 'assets/bgm/bgm_black_poodle.mp3',  gain: 0.54, restartOnSwitch: true  },
  boss_ddos:     { src: 'assets/bgm/bgm_boss.mp3',          gain: 0.45, restartOnSwitch: true  },
  boss_colossus: { src: 'assets/bgm/bgm_boss_colossus.mp3', gain: 0.65, restartOnSwitch: true  },
  boss_mitm:     { src: 'assets/bgm/bgm_boss_mitm.mp3',     gain: 0.50, restartOnSwitch: true  },
  boss_lee:      { src: 'assets/bgm/bgm_boss_lee.mp3',      gain: 0.59, restartOnSwitch: true  },
  boss_wang:     { src: 'assets/bgm/bgm_boss_wang.mp3',     gain: 0.82, restartOnSwitch: true  }
};
const bgmAudioPool = {};
let bgmVolume = 0.7;
let bgmMuted = false;
let bgmCurrentKey = null;
let bgmDesiredKey = 'title';
let bgmFadeTimer = null;
let bgmUnlockInstalled = false;
let bgmPlayRequest = null;

function loadBgmPrefs() {
  try {
    const v = localStorage.getItem(BGM_VOL_KEY);
    if (v !== null && !Number.isNaN(parseFloat(v))) {
      bgmVolume = Math.max(0, Math.min(1, parseFloat(v)));
    }
    bgmMuted = (localStorage.getItem(BGM_MUTE_KEY) === '1');
  } catch (e) {}
}

function saveBgmPrefs() {
  try {
    localStorage.setItem(BGM_VOL_KEY, bgmVolume.toFixed(2));
    localStorage.setItem(BGM_MUTE_KEY, bgmMuted ? '1' : '0');
  } catch (e) {}
}

function resolveBgmTrackKey(reqKey) {
  let k = BGM_TRACKS[reqKey] ? reqKey : 'normal';
  const visited = new Set();
  while (BGM_TRACKS[k] && !BGM_TRACKS[k].src && BGM_TRACKS[k].fallback && !visited.has(k)) {
    visited.add(k);
    k = BGM_TRACKS[k].fallback;
  }
  return (BGM_TRACKS[k] && BGM_TRACKS[k].src) ? k : 'normal';
}

function getBgmTargetVol(key) {
  const t = BGM_TRACKS[key];
  if (!t || bgmMuted || bgmVolume <= 0) return 0;
  return Math.max(0, Math.min(1, bgmVolume * t.gain));
}

function getOrCreateBgmAudio(key) {
  const rk = resolveBgmTrackKey(key);
  const t = BGM_TRACKS[rk];
  if (!t || !t.src) return null;
  if (!bgmAudioPool[rk]) {
    const a = new Audio(t.src);
    a.loop = true;
    a.preload = 'auto';
    a.volume = 0;
    bgmAudioPool[rk] = a;
  }
  return bgmAudioPool[rk];
}

function updateBgmUI() {
  const pct = Math.round(bgmVolume * 100);
  const effMuted = bgmMuted || pct === 0;
  const rng = document.getElementById('rng-bgm-vol');
  const val = document.getElementById('set-bgm-val');
  const btn = document.getElementById('btn-bgm-mute');
  const tbBtn = document.getElementById('tb-bgm-btn');
  if (rng) rng.value = String(pct);
  if (val) val.textContent = effMuted ? '靜音' : `${pct}%`;
  if (btn) {
    btn.textContent = effMuted ? '🔇' : (pct < 40 ? '🔉' : '🔊');
    btn.classList.toggle('muted', effMuted);
  }
  if (tbBtn) {
    tbBtn.textContent = effMuted ? '🔇' : (pct < 40 ? '🔉' : '🔊');
    tbBtn.title = effMuted ? '背景音樂：已靜音（點擊開啟）' : `背景音樂：${pct}%（點擊靜音）`;
  }
}

function installBgmAutoplayUnlock() {
  if (bgmUnlockInstalled) return;
  bgmUnlockInstalled = true;
  const events = ['pointerdown', 'keydown', 'touchstart'];
  const unlock = () => {
    bgmUnlockInstalled = false;
    for (const event of events) document.removeEventListener(event, unlock, true);
    if (bgmDesiredKey) switchBgmTrack(bgmDesiredKey);
  };
  for (const event of events) document.addEventListener(event, unlock, true);
}

function cancelBgmFade() {
  clearInterval(bgmFadeTimer);
  bgmFadeTimer = null;
}

function pauseOtherBgmTracks(active) {
  for (const audio of Object.values(bgmAudioPool)) {
    if (audio === active) continue;
    if (!audio.paused) audio.pause();
    audio.volume = 0;
  }
}

function fadeBgm(audio, target, duration, onComplete = null) {
  cancelBgmFade();
  const startVolume = audio.volume;
  const startTime = performance.now();
  bgmFadeTimer = setInterval(() => {
    const progress = Math.min(1, (performance.now() - startTime) / duration);
    const ease = 0.5 - 0.5 * Math.cos(Math.PI * progress);
    audio.volume = startVolume + (target() - startVolume) * ease;
    if (progress === 1) {
      cancelBgmFade();
      if (onComplete) onComplete();
    }
  }, 20);
}

function ensureBgmPlaying(audio) {
  if (!audio.paused || bgmPlayRequest?.audio === audio) return;
  const request = { audio };
  bgmPlayRequest = request;
  audio.play().catch(error => {
    if (bgmPlayRequest === request && error.name === 'NotAllowedError') installBgmAutoplayUnlock();
  }).finally(() => {
    if (bgmPlayRequest === request) bgmPlayRequest = null;
  });
}

function stopBgmSmooth() {
  if (!bgmDesiredKey) return;
  bgmDesiredKey = null;
  bgmPlayRequest = null;
  const audio = bgmAudioPool[bgmCurrentKey];
  bgmCurrentKey = null;
  pauseOtherBgmTracks(audio);
  cancelBgmFade();
  if (!audio || audio.paused) return;
  fadeBgm(audio, () => 0, 520, () => audio.pause());
}

function switchBgmTrack(reqKey) {
  if (!reqKey) {
    stopBgmSmooth();
    return;
  }
  const nextKey = resolveBgmTrackKey(reqKey);
  const audio = getOrCreateBgmAudio(nextKey);
  if (!audio) return;
  bgmDesiredKey = nextKey;
  // Only one track owns playback, including while the game is in the background.
  pauseOtherBgmTracks(audio);
  if (bgmCurrentKey === nextKey) {
    ensureBgmPlaying(audio);
    return;
  }

  cancelBgmFade();
  bgmPlayRequest = null;
  bgmCurrentKey = nextKey;
  if (BGM_TRACKS[nextKey].restartOnSwitch) audio.currentTime = 0;
  audio.volume = 0;
  ensureBgmPlaying(audio);
  fadeBgm(audio, () => getBgmTargetVol(nextKey), 440);
}

function refreshBgmVolume(smooth = false) {
  if (!bgmDesiredKey) return;
  switchBgmTrack(bgmDesiredKey);
  const audio = bgmAudioPool[bgmCurrentKey];
  const target = () => getBgmTargetVol(bgmCurrentKey);
  if (smooth) fadeBgm(audio, target, 360);
  else {
    cancelBgmFade();
    audio.volume = target();
  }
}

function getBossBgmTrackKey(combat) {
  const primary = combat && combat.enemies && combat.enemies[0];
  if (!primary) return 'boss_lee';
  if (primary.id === 'en_boss' || primary.id === 'en_hc_boss_automaton') return 'boss_colossus';
  if (primary.id === 'en_boss_mitm' || primary.id === 'en_hc_boss_twin_sun' || primary.id === 'en_hc_boss_twin_moon') return 'boss_mitm';
  if (primary.id === 'en_boss_ddos' || primary.id === 'en_hc_boss_inquisitor') return 'boss_ddos';
  if (primary.id === 'en_final_boss') return 'boss_lee';
  if (primary.id === 'en_primordial_wang') return 'boss_wang';
  return 'elite';
}

function getDesiredBgmKeyForScreen(screenId) {
  if (screenId === 'scr-home' || screenId === 'scr-select') return 'title';
  if (screenId === 'scr-tower-epilogue') return 'boss_lee';
  if (screenId === 'scr-combat' && G && G.combat) {
    if (G.combat.kind === 'boss' || G.combat.kind === 'final_boss' || G.combat.kind === 'primordial_boss') {
      return G.combat.bossBgmStarted ? getBossBgmTrackKey(G.combat) : null;
    }
    if (G.combat.kind === 'elite') {
      if (G.combat.enemies && G.combat.enemies.some(e => e.id === 'en_black_poodle')) return 'elite_poodle';
      if (G.combat.enemies && G.combat.enemies.some(e => e.id === 'en_kpa')) {
        return G.combat.kpaBgmStarted ? 'elite' : null;
      }
      return (G.act === 2 || G.act === 3) ? 'normal' : 'elite';
    }
    return 'battle';
  }
  return 'normal';
}

function syncBgmForScreen(screenId) {
  switchBgmTrack(getDesiredBgmKeyForScreen(screenId));
}

function onBgmVolumeInput(valStr) {
  const v = Math.max(0, Math.min(100, parseInt(valStr, 10) || 0));
  bgmVolume = v / 100;
  if (v > 0 && bgmMuted) bgmMuted = false;
  saveBgmPrefs();
  updateBgmUI();
  refreshBgmVolume();
}

function toggleBgmMute() {
  bgmMuted = !bgmMuted;
  if (!bgmMuted && bgmVolume === 0) bgmVolume = 0.5;
  saveBgmPrefs();
  updateBgmUI();
  refreshBgmVolume(true);
}

function initBgmSystem() {
  loadBgmPrefs();
  updateBgmUI();
  syncBgmForScreen(currentScreenId || 'scr-home');
  const resume = () => {
    if (document.visibilityState === 'visible' && bgmDesiredKey) switchBgmTrack(bgmDesiredKey);
  };
  window.addEventListener('focus', resume);
  document.addEventListener('visibilitychange', resume);
}

// ==================== 設定選單 ====================
function openSettingsModal() {
  const inRun = !!G;
  const inCombat = inRun && (currentScreenId === 'scr-combat');
  const inEvent = inRun && (currentScreenId === 'scr-event');
  const inLoot = inRun && (currentScreenId === 'scr-loot');
  document.getElementById('btn-set-resume').textContent = !inRun ? '關閉設定' : (inCombat ? '返回戰鬥' : '返回遊戲');
  document.getElementById('settings-hint').textContent = !inRun
    ? '可在此調整背景音樂音量、全螢幕模式或查閱百科大全。'
    : inCombat
      ? '儲存並退出後，下次讀檔將回到本層戰鬥剛開始時的初始狀態（牌序固定）。'
      : inLoot
        ? '儲存並退出後，下次讀檔將回到剛戰鬥完的獎勵畫面，可重新選擇獎勵且卡牌選項保持不變。'
        : inEvent
          ? '儲存並退出後，下次讀檔將回到剛進入此問號房時的事件與初始選項。'
          : '已自動保存於目前樓層，可安心隨時退出並於下次繼續。';
  const saveBtn = document.getElementById('btn-set-save');
  const abBtn = document.getElementById('btn-set-abandon');
  if (saveBtn) {
    saveBtn.style.display = inRun ? 'block' : 'none';
    saveBtn.textContent = G?.tutorial ? '返回首頁' : '💾 儲存並退出';
  }
  if (abBtn) abBtn.style.display = inRun && !G.tutorial ? 'block' : 'none';
  if (G?.tutorial) document.getElementById('settings-hint').textContent = '這場練習和正式遊戲的進度分開。';
  updateBgmUI();
  syncFastModeUI();
  document.getElementById('settings-modal').classList.add('open');
}

function closeSettingsModal() {
  document.getElementById('settings-modal').classList.remove('open');
}

function saveAndQuit() {
  // SL 核心：戰鬥中絕不覆蓋該層開局快照，保留剛進入本層時的快照！
  if (G && G.floorSnapshot) {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.floorSnapshot)); } catch (e) {}
  }
  closeSettingsModal();
  exitToTitle(false);
}

function abandonRun() {
  closeSettingsModal();
  exitToTitle(true);
}

function exitToTitle(wipeSave) {
  actionToken++;
  isBusy = false;
  cancelCardDrag();
  if (wipeSave && !G?.tutorial) clearSaveData();
  if (timerHandle) clearInterval(timerHandle);
  G = null;
  renderTutorialGuide();
  closeSettingsModal();
  document.getElementById('sts-topbar').classList.remove('show');
  document.getElementById('sts-relic-bar').classList.remove('show');
  document.getElementById('map-overlay').classList.remove('open');
  closeCompendiumModal();
  closeCardModal();
  closePotionMenu();
  cancelPotionTarget();
  clearHeroPreview();
  refreshContinueButton();
  showScreen('scr-home');
}

function resetToSelect() { exitToTitle(true); }

// ==================== 0. 遊戲主頁 & 進階模式解鎖系統 ====================
const STATS_KEY = 'crypto_spire_stats_v1';

function getAscensionData() {
  try {
    const raw = localStorage.getItem(ASC_KEY);
    const data = raw ? JSON.parse(raw) : {};
    return {
      DES: Number(data.DES) || 0,
      '3DES': Number(data['3DES']) || 0,
      AES: Number(data.AES) || 0
    };
  } catch (e) {
    return { DES: 0, '3DES': 0, AES: 0 };
  }
}

function getHeroMaxAscension(hid) {
  const data = getAscensionData();
  return Math.min(MAX_ASCENSION_LEVEL, Math.max(0, data[hid] || 0));
}

function unlockAscensionForHero(hid) {
  if (!hid) return 0;
  const data = getAscensionData();
  const cur = data[hid] || 0;
  const playedAsc = (G && G.ascension) ? G.ascension : 0;
  const target = Math.min(MAX_ASCENSION_LEVEL, Math.max(cur, playedAsc + 1));
  if (target > cur) {
    data[hid] = target;
    try { localStorage.setItem(ASC_KEY, JSON.stringify(data)); } catch (e) {}
    return target;
  }
  return 0;
}

function getDreadData() {
  try {
    const raw = localStorage.getItem(DREAD_KEY);
    const data = raw ? JSON.parse(raw) : {};
    return { DES: !!data.DES, '3DES': !!data['3DES'], AES: !!data.AES };
  } catch (e) {
    return { DES: false, '3DES': false, AES: false };
  }
}

function isDreadUnlocked(hid) {
  return !!getDreadData()[hid];
}

function unlockDreadForHero(hid) {
  if (!hid) return false;
  const data = getDreadData();
  if (data[hid]) return false;
  data[hid] = true;
  try { localStorage.setItem(DREAD_KEY, JSON.stringify(data)); } catch (e) {}
  return true;
}

function getEndingData() {
  try {
    const raw = localStorage.getItem(ENDING_KEY);
    const data = raw ? JSON.parse(raw) : {};
    return { DES: !!data.DES, '3DES': !!data['3DES'], AES: !!data.AES };
  } catch (e) {
    return { DES: false, '3DES': false, AES: false };
  }
}

function isEndingUnlocked(hid) {
  return !!getEndingData()[hid];
}

function unlockEndingForHero(hid) {
  if (!hid) return false;
  const data = getEndingData();
  if (data[hid]) return false;
  data[hid] = true;
  try { localStorage.setItem(ENDING_KEY, JSON.stringify(data)); } catch (e) {}
  return true;
}

function hasClearedDreadMode() {
  const ending = getEndingData();
  if (Object.values(ending).some(Boolean)) return true;
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (raw) {
      const st = JSON.parse(raw);
      if (Array.isArray(st.runs) && st.runs.some(r => r && r.victory && r.dread)) return true;
    }
  } catch (e) {}
  return false;
}

function generateRandomErrorCode() {
  const hex = (len) => Array.from({ length: len }, () => '0123456789ABCDEF'[Math.floor(Math.random() * 16)]).join('');
  const prefixes = ['ERR_0x', 'FATAL_0x', 'FAULT_0x', 'SEG_0x', 'SYS_ERR::0x', 'MEM_0x'];
  const tags = ['NULL_PTR', 'CORRUPT', 'OVERFLOW', 'UNHANDLED', 'STACK_ERR', 'ACCESS_DENIED', 'DESYNC'];
  const p = prefixes[Math.floor(Math.random() * prefixes.length)];
  const t = tags[Math.floor(Math.random() * tags.length)];
  const mode = Math.floor(Math.random() * 3);
  if (mode === 0) return `${p}${hex(8)}::${t}`;
  if (mode === 1) return `${p}${hex(4)}-${hex(4)}-${hex(4)} [${t}]`;
  return `0x${hex(4)}_${hex(4)}_0x${hex(4)} // ${t}`;
}

function refreshHomeSplash() {
  const el = document.getElementById('home-splash');
  if (!el) return;
  if (hasClearedDreadMode()) {
    el.textContent = generateRandomErrorCode();
    el.classList.add('is-corrupted');
  } else {
    el.textContent = '塔頂有著神秘的主人...';
    el.classList.remove('is-corrupted');
  }
}

function getActiveDreadDominion() {
  if (!G || !G.dreadMode) return null;
  if (G.act === 3) {
    return {
      id: 'dread_ending',
      name: '終幕的壓迫',
      desc: '結局模式終幕：完成最後的整補，直面原初之王的最終考驗。'
    };
  }
  if (G.act === 2) {
    return {
      id: 'dread_lee',
      name: '終焉「CodeName:Lee」的支配',
      desc: '第二幕所有敵人的最大生命 +5%，每段攻擊傷害與基礎格擋各 +1；左右手會在同回合發動夾擊。'
    };
  }
  if (G.act1Boss2Id === 'en_boss') {
    return {
      id: 'dread_colossus',
      name: '暴力破解巨像的支配',
      desc: '第一幕非首領戰：敵人開場獲得 +2 力量，偶數回合往抽牌堆塞入「竄改封包」。'
    };
  }
  if (G.act1Boss2Id === 'en_boss_mitm') {
    return {
      id: 'dread_mitm',
      name: '中間人幻影的支配',
      desc: '第一幕非首領戰：敵人開場獲得 1 層人工製品，第 3 回合玩家獲得 2 層脆弱與 2 層虛弱。'
    };
  }
  if (G.act1Boss2Id === 'en_hc_boss_inquisitor') {
    return {
      id: 'dread_inquisitor',
      name: '大教堂審判官的支配',
      desc: '第一幕非首領戰：敵人開場獲得 10 點格擋，第 3 回合往抽牌堆塞入 2 張「竄改封包」並施加 1 層虛弱。'
    };
  }
  if (G.act1Boss2Id === 'en_hc_boss_automaton') {
    return {
      id: 'dread_automaton',
      name: '皇城鐘錶巨龍的支配',
      desc: '第一幕非首領戰：敵人開場獲得 +1 力量與 6 點格擋，偶數回合往抽牌堆塞入「WEP 雜訊」。'
    };
  }
  if (G.act1Boss2Id === 'en_hc_boss_twin_sun') {
    return {
      id: 'dread_twins',
      name: '王城雙子星的支配',
      desc: '第一幕非首領戰：敵人開場獲得 1 層人工製品，第 3 回合施加 2 層易傷並往手牌塞入「干擾雜波」。'
    };
  }
  return {
    id: 'dread_ddos',
    name: '洪流核心的支配',
    desc: '第一幕非首領戰：偶數回合往抽牌堆塞入「WEP 雜訊」，第 3 回合玩家獲得 2 層脆弱。'
  };
}

function applyAscGoldGain(amount) {
  if (amount <= 0) return 0;
  return (G && (G.ascension || 0) >= 2) ? Math.max(1, Math.round(amount * 0.80)) : amount;
}

function getAscensionSummaryText(lvl) {
  const lines = [];
  for (let i = 1; i <= lvl; i++) {
    const r = ASCENSION_RULES[i];
    if (r) lines.push(`Lv.${i}【${r.name}】：${r.desc}`);
  }
  if (G && G.dreadMode) {
    const dom = getActiveDreadDominion();
    lines.push(G.endingMode
      ? `🌌 結局模式：含恐懼模式與 A0～A5 全部負面增益，擊敗第二幕終焉「CodeName:Lee」後開啟終幕「???」。`
      : `👁️ 恐懼模式：含 A0～A5 全部規則`);
    if (G.act === 2) lines.push('終焉覺醒另施加 1 層脆弱和 1 層易傷。Lee 每次覺醒獲得 1 層人工製品，偶數次覺醒清除自身負面效果。');
    if (dom) lines.push(`【${dom.name}】：${dom.desc}`);
  }
  return lines.join('\n');
}

function openBetaInfo(title, html) {
  const dialog = document.getElementById('beta-info-dialog');
  document.getElementById('beta-info-title').textContent = title;
  document.getElementById('beta-info-body').innerHTML = html;
  if (!dialog.open) dialog.showModal();
}

function openDifficultyInfo() {
  if (!G) return;
  const rules = getAscensionSummaryText(G.ascension);
  openBetaInfo(G.endingMode ? '結局模式' : (G.dreadMode ? '恐懼模式' : `進階 A${G.ascension}`),
    `<ul>${(rules || '基礎難度。').split('\n').map(rule => `<li>${rule}</li>`).join('')}</ul>
    <p>打倒至少兩隻菁英，才能從塔頂進入第二章「終焉」。</p>`);
}

const COMBAT_TUTORIAL_ROLES = {
  DES: {
    attack: 'des_strike', guard: 'des_defend', extra: ['des_ebox', 'des_swap'],
    mechanic: 'L 態讓攻擊多造成 2 點傷害，打出攻擊後切到 R 態。R 態讓防禦牌多給 2 點格擋，打出技能後切回 L 態。'
  },
  '3DES': {
    attack: 'tdes_enc', guard: 'tdes_dec', extra: ['tdes_ede', 'tdes_k2'],
    mechanic: '每打出一張牌就讓 E-D-E 循環前進一步。每打三張牌就走完一圈，初始遺物會給你 4 點格擋。'
  },
  AES: {
    attack: 'aes_sub', guard: 'aes_shift', extra: ['aes_mix', 'aes_ark'],
    mechanic: '卡牌上的 ①～④ 對應四格矩陣。四格都亮起就會爆發。可以依照手牌與敵人意圖自由決定順序。'
  }
};

const COMBAT_TUTORIAL_TOUR = [
  {
    title: '敵人意圖與生命',
    text: '敵人頭上的劍和數字表示下一次會打幾點傷害。盾代表格擋，向上箭頭代表強化，紫色干擾圖示代表負面效果。敵人腳下的紅條是生命。',
    highlight: '#enemies-wrap'
  },
  {
    title: '你的生命、格擋和角色機制',
    text: '紅條歸零就會戰敗。藍盾是格擋，會先抵擋攻擊傷害。角色頭上顯示專屬機制，生命條下方則顯示力量、虛弱、易傷等效果。',
    highlight: '#hero-unit'
  },
  {
    title: '能量和手牌',
    text: '圓球的數字是剩餘能量／每回合的基本能量。牌左上角是費用，下方是效果。攻擊牌通常要拖到敵人身上，防禦等不用選對象的牌往上拖就能打出。',
    highlight: '#energy-orb, #hand-fan'
  },
  {
    title: '抽牌堆、棄牌堆、消耗堆',
    text: '點擊牌堆可以檢視內容。抽牌堆用完時，棄牌會洗回抽牌堆。消耗堆的牌通常要等本場戰鬥結束才會回到牌組。',
    highlight: '#btn-draw-pile, #btn-discard-pile, #btn-exhaust-pile'
  },
  {
    title: '血量、金幣、難度、藥水和遺物',
    text: '❤️ 是生命，金幣可在商店消費。A0 是目前難度，點一下可看規則。藥水用一次就會消失，遺物會在條件符合時自動生效。',
    highlight: '.tb-left, #sts-relic-bar .relic-icon'
  },
  {
    title: '地圖、牌組與設定',
    text: '梯子和時鐘分別顯示進度與時間。右上角可看地圖或整副牌組、開關音樂、切換全螢幕和開啟設定。現在來打第一張牌。',
    highlight: '.tb-center, .tb-right'
  }
];

async function openTutorial(heroId = 'DES') {
  const kit = COMBAT_TUTORIAL_ROLES[heroId];
  if (!kit || heroId === SEALED_HERO || (G && !G.tutorial)) return;
  const hero = { ...GAME_DATA.heroes[heroId] };
  const map = buildGraphMap(hero.mapFloors, 0, createSeededRng(120));
  const firstNode = Object.values(map.nodes).find(node => node.floor === 1);
  firstNode.visited = true;
  const [extraAttack, extraSkill] = kit.extra;
  const drawOrder = [
    kit.attack, kit.guard, extraAttack, kit.attack, kit.guard, extraSkill,
    kit.attack, kit.guard, 'st_wep', extraAttack, extraSkill, kit.attack
  ];
  G = {
    tutorial: { step: 0, phase: 'tour' },
    hero, hp: hero.maxHp, maxHp: hero.maxHp, gold: hero.gold,
    deck: drawOrder.map(id => cloneCard(id)), relics: [hero.relicId],
    potions: ['pot_fire', null, null], floor: 1, act: 1, ascension: 0, dreadMode: false,
    map, currentNodeId: firstNode.id, startTime: Date.now(), combat: null, floorSnapshot: null
  };
  document.getElementById('sts-topbar').classList.add('show');
  document.getElementById('sts-relic-bar').classList.add('show');
  if (timerHandle) clearInterval(timerHandle);
  timerHandle = setInterval(updateTimer, 1000);
  updateTimer();
  const room = createEncounterRoomData('enemy', 1, 'en_sniff');
  Object.assign(room.enemies[0], { hp: 23, maxHp: 23, atk: 5 });
  room.combatSeed = 120;
  await startCombatFromSnapshot(room);
}

function advanceTutorialTour(skip = false) {
  const tutorial = G?.tutorial;
  if (!tutorial || tutorial.phase !== 'tour' || isBusy) return;
  if (skip || tutorial.step === COMBAT_TUTORIAL_TOUR.length - 1) tutorial.phase = 'attack';
  else tutorial.step++;
  renderCombat();
}

function backTutorialTour() {
  const tutorial = G?.tutorial;
  if (!tutorial || tutorial.phase !== 'tour' || isBusy || tutorial.step === 0) return;
  tutorial.step--;
  renderCombat();
}

function finishTutorial(victory) {
  isBusy = false;
  G.tutorial.phase = victory ? 'won' : 'lost';
  renderCombat();
}

function renderTutorialGuide() {
  const guide = document.getElementById('combat-tutorial');
  document.querySelectorAll('.tutorial-highlight').forEach(el => el.classList.remove('tutorial-highlight'));
  const tutorial = G?.tutorial;
  guide.hidden = !tutorial;
  if (!tutorial) return;
  const kit = COMBAT_TUTORIAL_ROLES[G.hero.id];
  const cardTarget = id => {
    const card = G.combat.hand.find(held => held.id === id);
    return card ? `#hand-fan [data-uid="${card.uid}"]` : '#hand-fan';
  };
  const intro = tutorial.phase === 'tour';
  const result = tutorial.phase === 'won' || tutorial.phase === 'lost';
  let lesson;
  if (intro) {
    lesson = COMBAT_TUTORIAL_TOUR[tutorial.step];
    if (tutorial.step === 1) lesson = { ...lesson, text: lesson.text + ' ' + kit.mechanic };
  }
  else if (tutorial.phase === 'attack') lesson = {
    title: '先攻擊',
    text: `把【${GAME_DATA.cards[kit.attack].name}】拖到史萊姆身上放開。留意牠的紅條和你剩下的能量。`,
    highlight: `${cardTarget(kit.attack)}, #enemies-wrap`
  };
  else if (tutorial.phase === 'guard') lesson = {
    title: '用格擋接下攻擊',
    text: `把【${GAME_DATA.cards[kit.guard].name}】向上拖並放開。看角色生命條旁的藍盾增加。`,
    highlight: cardTarget(kit.guard)
  };
  else if (tutorial.phase === 'end') lesson = {
    title: '結束回合',
    text: '按下「結束回合」後，敵人會執行意圖。沒有保留或消耗效果的手牌會進棄牌堆。輪到你時，能量會補滿並抽新牌。',
    highlight: '#btn-end-turn, #hero-block-shield'
  };
  else if (tutorial.phase === 'practice') lesson = {
    title: '擊敗史萊姆',
    text: G.potions.includes('pot_fire')
      ? '左上角是火焰藥劑，拖到敵人身上可造成 18 點傷害，無需能量。你也可以繼續攻擊、格擋並結束回合。'
      : '繼續用攻擊牌擊敗史萊姆。想試試消耗堆，可以打出手中紫色的 WEP 雜訊。',
    highlight: G.potions.includes('pot_fire') ? '#tb-potions .pot-slot.filled' : ''
  };
  else lesson = {
    title: tutorial.phase === 'won' ? '教學戰勝利' : '再試一次',
    text: tutorial.phase === 'won'
      ? '你已經完成實戰教學。可以回首頁開始正式遊戲，或換一位角色練習不同的專屬機制。'
      : '先看敵人的意圖，再用格擋保住生命。你可以重打這場練習。'
  };
  guide.classList.toggle('near-bottom', result || (intro && [0, 1, 4, 5].includes(tutorial.step)));
  const title = guide.querySelector('h2');
  const details = guide.querySelector('p');
  if (title.textContent !== lesson.title) title.textContent = lesson.title;
  if (details.textContent !== lesson.text) details.textContent = lesson.text;
  guide.querySelector('.tutorial-tour-buttons').hidden = !intro;
  guide.querySelector('.tutorial-role-buttons').hidden = !result;
  guide.querySelector('.tutorial-next').textContent = tutorial.step === COMBAT_TUTORIAL_TOUR.length - 1 ? '開始出牌' : '下一步';
  guide.querySelector('.tutorial-back').hidden = tutorial.step === 0;
  guide.querySelectorAll('.tutorial-tour-buttons button').forEach(button => { button.disabled = isBusy; });
  document.getElementById('btn-end-turn').disabled = isBusy || !['end', 'practice'].includes(tutorial.phase);
  if (lesson.highlight) {
    document.querySelectorAll(lesson.highlight).forEach(el => el.classList.add('tutorial-highlight'));
  }
}

function initHomeScreen() {
  syncFastModeUI();
  const bg = document.getElementById('home-bg-svg');
  bg.innerHTML = `<svg width="100%" height="100%" preserveAspectRatio="xMidYMax slice" viewBox="0 0 1280 720">
    <defs>
      <radialGradient id="homeGlow" cx="64%" cy="32%" r="48%">
        <stop offset="0%" stop-color="#d8a84e" stop-opacity="0.24"/>
        <stop offset="52%" stop-color="#6b4b3e" stop-opacity="0.1"/>
        <stop offset="100%" stop-color="#000" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="spireGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#3a332e"/>
        <stop offset="55%" stop-color="#211d1a"/>
        <stop offset="100%" stop-color="#0c0a09"/>
      </linearGradient>
    </defs>
    <rect width="1280" height="720" fill="url(#homeGlow)"/>
    <!-- 遠景暮星 -->
    <circle cx="140" cy="110" r="1.8" fill="#f5de9b" opacity="0.55"/>
    <circle cx="320" cy="74" r="1.4" fill="#e6d8bd" opacity="0.45"/>
    <circle cx="960" cy="95" r="2" fill="#f5de9b" opacity="0.62"/>
    <circle cx="1110" cy="155" r="1.5" fill="#e6d8bd" opacity="0.45"/>
    <circle cx="880" cy="175" r="1.6" fill="#d9c293" opacity="0.45"/>
    <!-- 遠景暗岩山脈 -->
    <path d="M0 720 L0 520 L210 385 L420 512 L680 355 L980 492 L1180 392 L1280 462 L1280 720 Z" fill="#141114" opacity="0.92"/>
    <!-- 巨型尖塔石質剪影 -->
    <path d="M770 720 L798 168 L822 64 L846 168 L874 720 Z" fill="url(#spireGrad)" stroke="#52463a" stroke-width="2"/>
    <path d="M792 260 H852 M786 385 H858 M780 515 H864" stroke="#14100d" stroke-width="3" opacity="0.6"/>
    <circle cx="822" cy="108" r="9" fill="#f0d27a" opacity="0.82"/>
    <circle cx="822" cy="108" r="36" fill="#c9953b" opacity="0.2"/>
    <!-- 暮色煙雲 -->
    <ellipse cx="300" cy="592" rx="340" ry="70" fill="#211d20" opacity="0.68"/>
    <ellipse cx="920" cy="562" rx="420" ry="76" fill="#1d1a1d" opacity="0.72"/>
    <ellipse cx="640" cy="682" rx="680" ry="82" fill="#0d0b0c" opacity="0.94"/>
  </svg>`;
  refreshContinueButton();
  refreshHomeSplash();
}

function goToCharacterSelect() {
  clearHeroPreview();
  showScreen('scr-select');
}

function returnToHome() {
  clearHeroPreview();
  refreshContinueButton();
  showScreen('scr-home');
}

function recordRunStats(victory, elapsedSec, finalScore = 0) {
  let isNewBestScore = false;
  try {
    const raw = localStorage.getItem(STATS_KEY);
    const st = raw ? JSON.parse(raw) : { plays: 0, wins: 0, bestFloor: {}, bestTimeSec: null, bestScore: 0 };
    st.plays++;
    if (victory) {
      st.wins++;
      if (st.bestTimeSec === null || elapsedSec < st.bestTimeSec) st.bestTimeSec = elapsedSec;
    }
    if (finalScore > (st.bestScore || 0)) {
      st.bestScore = finalScore;
      isNewBestScore = true;
    }
    const hid = G.hero.id;
    const run = {
      date: Date.now(), hero: hid, ascension: G.ascension || 0, dread: !!G.dreadMode, ending: !!G.endingMode,
      victory, act: G.act, floor: G.floor, elapsedSec, score: finalScore,
      hp: G.hp, maxHp: G.maxHp, gold: G.gold, battles: G.battlesWon,
      elites: G.elitesDefeated || 0, bosses: G.bossesDefeated || 0,
      encounter: G.combat?.enemies.map(enemy => enemy.id) || [],
      deck: G.deck.map(({ id, upgraded, ritualBonus }) => ({ id, upgraded, ritualBonus })),
      relics: [...G.relics], potions: G.potions.filter(Boolean)
    };
    st.runs = [run, ...(st.runs || [])].slice(0, 100);
    st.bestFloor[hid] = Math.max(st.bestFloor[hid] || 0, G.floor);
    localStorage.setItem(STATS_KEY, JSON.stringify(st));
  } catch (e) {}
  return isNewBestScore;
}

function openHomeStats() {
  let st = { plays: 0, wins: 0, bestFloor: {}, bestTimeSec: null, bestScore: 0 };
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (raw) st = JSON.parse(raw);
  } catch (e) {}
  const bestTime = st.bestTimeSec === null ? '尚無通關紀錄'
    : `${String(Math.floor(st.bestTimeSec / 60)).padStart(2, '0')}:${String(st.bestTimeSec % 60).padStart(2, '0')}`;
  const asc = getAscensionData();
  const dread = getDreadData();
  const ending = getEndingData();
  const fmtAsc = hid => ending[hid]
    ? `<span style="color:#ff85a2;margin-left:8px;font-size:0.84rem;">🌌 結局模式已解鎖</span>`
    : dread[hid]
    ? `<span style="color:#f0abfc;margin-left:8px;font-size:0.84rem;">👁️ 恐懼模式已解鎖</span>`
    : (asc[hid] > 0
      ? `<span style="color:#fca5a5;margin-left:8px;font-size:0.84rem;">🔥 進階 Lv.${asc[hid]} 已解鎖</span>`
      : `<span style="color:#64748b;margin-left:8px;font-size:0.82rem;">（通關解鎖進階）</span>`);
  document.getElementById('stats-body').innerHTML = `
    <div>🎮 總遊玩局數：<strong>${st.plays}</strong> 局</div>
    <div>🏆 登頂通關次數：<strong style="color:#4ade80;">${st.wins}</strong> 次</div>
    <div>🏅 歷史最高分數：<strong style="color:#fde047;">${(st.bestScore || 0).toLocaleString()}</strong> 分</div>
    <div>⏱️ 最速通關時間：<strong style="color:#38bdf8;">${bestTime}</strong></div>
    <hr style="border-color:#334155;margin:10px 0;">
    <div>🗝️ DES 最高紀錄：第 <strong>${st.bestFloor.DES || 0}</strong> / 16 層 ${fmtAsc('DES')}</div>
    <div>🏰 3DES 最高紀錄：第 <strong>${st.bestFloor['3DES'] || 0}</strong> / 16 層 ${fmtAsc('3DES')}</div>
    <div>💠 AES-256 最高紀錄：第 <strong>${st.bestFloor.AES || 0}</strong> / 14 層 ${fmtAsc('AES')}</div>
  `;
  const body = document.getElementById('stats-body');
  const heading = document.createElement('h3');
  heading.textContent = '歷史對局';
  body.appendChild(heading);
  const runs = st.runs || [];
  if (runs.length === 0) {
    const empty = document.createElement('p');
    empty.textContent = '完成一局後，這裡會顯示角色、牌組和戰鬥結果。';
    body.appendChild(empty);
  }
  for (const run of runs) {
    const row = document.createElement('details');
    row.className = 'run-history-row';
    const summary = document.createElement('summary');
    summary.textContent = `${run.victory ? '勝利' : '戰敗'} · ${GAME_DATA.heroes[run.hero]?.name || run.hero} · ${run.ending ? '結局' : (run.dread ? '恐懼' : 'A' + run.ascension)} · ${new Date(run.date).toLocaleString()}`;
    row.appendChild(summary);
    const info = document.createElement('div');
    const time = `${Math.floor(run.elapsedSec / 60)}:${String(run.elapsedSec % 60).padStart(2, '0')}`;
    const names = run.encounter.map(id => getEnemyTmpl(id)?.name || id);
    const actLbl = run.act === 3 ? '終幕' : (run.act === 2 ? '終焉' : '第一幕');
    info.textContent = `${actLbl}第 ${run.floor} 層 · ${run.score} 分 · ${time} · 生命 ${run.hp}/${run.maxHp} · ${run.gold} 金幣 · 擊敗 ${run.elites} 隻菁英、${run.bosses} 位首領 · ${run.battles} 場勝利${names.length ? ' · 最後交戰 ' + names.join('、') : ''}`;
    row.appendChild(info);
    const loot = document.createElement('div');
    loot.textContent = '遺物 ' + (run.relics.map(id => GAME_DATA.relics[id]?.name || id).join('、') || '無')
      + ' ｜ 藥水 ' + (run.potions.map(id => GAME_DATA.potions[id]?.name || id).join('、') || '無');
    row.appendChild(loot);
    const deck = document.createElement('ul');
    const groups = new Map();
    for (const card of run.deck) {
      const label = (GAME_DATA.cards[card.id]?.name || card.id) + (card.upgraded ? '+' : '')
        + (card.ritualBonus ? `（永久 +${card.ritualBonus} 傷）` : '');
      groups.set(label, (groups.get(label) || 0) + 1);
    }
    for (const [label, amount] of groups) {
      const card = document.createElement('li');
      card.textContent = `${amount} × ${label}`;
      deck.appendChild(card);
    }
    row.appendChild(deck);
    body.appendChild(row);
  }
  document.getElementById('stats-modal').classList.add('open');
}

function closeStatsModal() {
  document.getElementById('stats-modal').classList.remove('open');
}

function openHomeCompendium() {
  openCompendiumModal('DES');
}

const SEEN_KEY = 'crypto_spire_seen_v1';
const SEEN_RELIC_KEY = 'crypto_spire_seen_relics_v1';
const SEEN_POTION_KEY = 'crypto_spire_seen_potions_v1';
const SEEN_ENEMY_KEY = 'crypto_spire_seen_enemies_v1';
const ENEMY_TIER_ZH = {
  easy: '弱怪', hard: '強怪', elite: '精英', boss: '首領', final_boss: '終章首領'
};
const ENEMY_SKILL_SUMMARY = {
  sniff:      '行動循環：攻擊 → 格擋 → 施加 2 層虛弱（流量嗅探）。',
  mod:        '行動循環：攻擊 → 棄牌堆塞入「竄改封包」＋1 層脆弱 → 重擊。',
  cto:        '行動循環：格擋 → 攻擊 → 強化 +2 力量。',
  mite:       '行動循環：攻擊 → 抽牌堆塞入「干擾雜波（虛無）」→ 格擋。',
  leech:      '行動循環：攻擊 → 強化 +2 力量 → 強化重擊。',
  jam:        '行動循環：攻擊 → 高額格擋 → 施加 2 層脆弱（頻段阻塞）。',
  forge:      '行動循環：強化 +2 力量 → 2 連擊 → 格擋。',
  cca:        '行動循環：手牌塞入「竄改封包」＋1 虛弱＋1 易傷 → 重擊 → 格擋。',
  hound:      '行動循環：2 連擊 → 施加 2 層易傷 → 高傷重擊。',
  sentry:     '行動循環：厚重格擋 → 重擊 → 抽牌堆塞入「WEP 雜訊」＋2 層脆弱。',
  wraith:     '行動循環：施加 1 層虛弱＋1 層易傷＋2 層侵蝕 → 攻擊 → 強化 +3 力量。',
  golem:      '開場自帶 1 層人工製品；循環：格擋 → 攻擊 → 強化 +2 力量 → 重擊。',
  kpa:        '【刻印】玩家每打出 1 張牌，明文獵手受到傷害 +10%（回合結束清零）。第 1 回合沉睡不動，第 2 回合甦醒 +10 力量並啟動戰鬥音樂，第 3 回合起每回合發動重擊。',
  cpa:        '雙體精英（2 隻同時登場，意圖每回合錯開）：甲為「攻擊 → 格擋 → 密文神諭」，乙為「密文神諭 → 攻擊 → 格擋」；密文神諭會往手牌塞入「竄改封包」並施加 1 層脆弱。',
  nemesis:    '精英 3 回合節奏：攻擊 → 進入 1 層無實體（0 傷害）→ 無實體期間交替發動重擊或「虛空雜波（抽牌堆塞干擾雜波＋1 虛弱）」。',
  black_poodle: '好戰：受到攻擊時獲得 1 點力量。首回合發動「低吼・猛撲」（1 層虛弱＋1 層脆弱＋2 連擊＋力量 +1），之後交替重擊 (+2 力量) 與二連擊 (+1 力量)。',
  hc_pickpocket: '循環：攻擊 → 偷取 8 金幣並格擋（擊殺全額奪回）→ 強化攻擊。',
  hc_crier:      '循環：棄牌堆塞「干擾雜波」＋1 虛弱 → 攻擊 → 全體友軍 +1 力量並自得格擋。',
  hc_guard:      '循環：舉盾格擋 → 攻擊 → 重擊。',
  hc_pigeon:     '循環：高速 2 連擊 → 力量 +2 → 2 連擊。',
  hc_taxman:     '循環：攻擊 → 施加 1 層脆弱並塞「竄改封包」至棄牌堆 → 格擋。',
  hc_knight:     '【明文鋼鎧】每回合首次受攻擊時獲 3 格擋。循環：鐵壁格擋 → 重擊 → 力量 +2 並格擋。',
  hc_phisher:    '循環：抽牌堆塞「竄改封包」＋1 虛弱＋1 易傷 → 2 連擊 → 格擋。',
  hc_alchemist:  '循環：施加 2 層脆弱與 2 層侵蝕 → 攻擊 → 全體友軍 +1 力量。',
  hc_bell:       '開場自帶 1 層人工製品。循環：手牌塞「干擾雜波」＋1 虛弱 → 重擊 → 格擋。',
  hc_thug:       '循環：2 連擊 → 力量 +2 → 重擊。',
  hc_sniper:     '循環：瞄準（格擋＋力量 +1）→ 狙擊重擊 → 施加 2 層易傷。',
  hc_carriage:   '循環：厚重格擋 → 衝撞重擊 → 抽牌堆塞「WEP 雜訊」＋2 層脆弱。',
  hc_council_tax:    '【市集三議會・同盟誓約】任一議員陣亡時，存活議員 +1 力量與 +6 格擋。循環：攻擊 → 2 層脆弱＋竄改封包 → 2 連擊。',
  hc_council_judge:  '【市集三議會・同盟誓約】任一議員陣亡時，存活議員 +1 力量與 +6 格擋。循環：全體友軍 +6 格擋 → 重擊 → 施加 2 層易傷。',
  hc_council_herald: '【市集三議會・同盟誓約】任一議員陣亡時，存活議員 +1 力量與 +6 格擋。循環：全體友軍 +1 力量 → 抽牌堆塞「干擾雜波」＋1 虛弱 → 攻擊。',
  hc_sentinel:       '【鐘擺回響】每回合結束被動 +1 力量；奇數回合高鳴 3 連擊並獲格擋，偶數回合沉響重擊。擊破其格擋可中斷本回合力量成長並施加 1 層易傷！',
  hc_puppeteer:      '【殘絲傀儡】循環：抽牌堆塞「干擾雜波」＋1 虛弱 → 2 連擊 → 格擋＋1 力量。生命歸零後分裂召喚 2 隻「失控木偶」（首回合眩暈）。',
  hc_puppet:         '由黃金偶劇師斷線釋放，登場首回合眩暈，之後每回合攻擊並自增 +1 力量。',
  hc_boss_inquisitor: '【明文天秤】開場 1 層人工製品。單回合出牌超過 4 張時，每多打 1 張使審判官獲 3 格擋；若擊破其格擋將觸發【法典動搖】施加 1 層虛弱（每回合限 1 次）。循環：公開審訊 → 重擊 → 格擋＋1 力量 → 3 連擊。',
  hc_boss_automaton:  '【過載齒輪】每行動充能 +1；循環 2 連擊 → 格擋＋WEP 雜訊 → +1 力量＋2 脆弱，充能滿 3 層時施放毀滅重擊「鐘塔大崩鳴」，隨後歸零並自陷 2 層易傷！',
  hc_boss_twin_sun:   '【王城雙子星・日蝕共鳴】與永夜策士並肩作戰，任一方陣亡時存活方清除負面並獲 +2 力量與 14 格擋。循環：烈日二連斬 → 格擋＋1 力量 → 烈日重擊。',
  hc_boss_twin_moon:  '【王城雙子星・日蝕共鳴】開場 1 層人工製品。循環：全體格擋＋竄改封包 → 月蝕低語（虛弱＋脆弱）→ 星芒二連擊＋全體力量 +1。',
  lee_left:   '從左側包夾。先替同伴加格擋，再施以重擊或封包干擾。兩手都在場時，從背後打來的攻擊傷害增加 50%。',
  lee_right:  '從右側包夾。用快速連擊和逐步強化施壓。用指定目標的牌或藥水可切換朝向。',
  boss:       '首回合對自己啟動暴力破解並獲得力量，之後反覆重擊並增加力量。自戰鬥開始累計受到足夠生命傷害後清空力量並眩暈一回合，再循環強制整理、重擊、二連擊後力量＋2。',
  boss_mitm:  '開場 1 層人工製品。重擊 → 棄牌堆塞干擾雜波並獲得力量 → 二連擊，偶數回合同時獲得 1 層無實體。',
  boss_ddos:  '首回合啟動核心協議，之後循環洪流淹沒、三連擊、格擋、力量 +2，且每個行動增加核心數值。生命歸零後進入無敵，在第二個敵方回合自爆。',
  final_boss: '【終焉首領｜終焉「CodeName:Lee」】：開場 2 層人工製品與終焉鎖界（每回合最多承受最大生命五分之一的生命傷害，無條件捨去）。第 1 回合施放「你才是挑戰者」往棄牌堆塞入全狀態牌並施加 99 虛弱與 99 易傷；隨後循環：3 連斬 → 終焉審判重擊 → 終焉覺醒（+2 力量與格擋）。',
  boss_primordial_wang: '【終幕最終首領｜原初之王:王條悟】：進場先手施放「你才是挑戰者+」（99 層易傷、99 層虛弱、99 層脆弱）。循環 3 次「離散之拳 45 → Rock\'n\'Roll 3×15 → 讓氣氛更加熱鬧一點吧!(力量+1)」，若仍存活則施放「一切都結束了」(力量+99) 後接 15 連擊，撐過即勝。'
};
const RELIC_RAR_ZH = {
  starter: '初始遺物', common: '普通遺物', uncommon: '罕見遺物',
  rare: '稀有遺物', event: '事件遺物', shop: '商店遺物'
};
const POTION_RAR_ZH = {
  common: '普通藥水', uncommon: '罕見藥水', rare: '稀有藥水'
};
let activeCompMode = 'cards';
let activeCompTab = 'DES';
let pendingPotionSlot = null;
let openPotionMenuSlot = null;
let activePotionDrag = null;
let suppressPotionClickUntil = 0;
let potionAimActive = false;
let potionAimOrigin = { x: 0, y: 0 };
let potionAimPointerDown = false;
let potionAimGhost = null;

function getSeenCardSet() {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch (e) { return new Set(); }
}

function markCardsSeen(cardIds) {
  if (G?.tutorial) return;
  if (!cardIds || cardIds.length === 0) return;
  const set = getSeenCardSet();
  let changed = false;
  cardIds.forEach(id => {
    if (id && GAME_DATA.cards[id] && !set.has(id)) { set.add(id); changed = true; }
  });
  if (changed) {
    try { localStorage.setItem(SEEN_KEY, JSON.stringify([...set])); } catch (e) {}
  }
}

function getSeenRelicSet() {
  try {
    const raw = localStorage.getItem(SEEN_RELIC_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch (e) { return new Set(); }
}

function markRelicsSeen(relicIds) {
  if (G?.tutorial) return;
  if (!relicIds || relicIds.length === 0) return;
  const set = getSeenRelicSet();
  let changed = false;
  relicIds.forEach(id => {
    if (id && GAME_DATA.relics[id] && !set.has(id)) { set.add(id); changed = true; }
  });
  if (changed) {
    try { localStorage.setItem(SEEN_RELIC_KEY, JSON.stringify([...set])); } catch (e) {}
  }
}

function grantRelic(rid) {
  if (!G || !rid || G.relics.includes(rid) || (rid === 'rel_wang_vault' && G.hp <= 30)) return false;
  G.relics.push(rid);
  markRelicsSeen([rid]);
  if (rid === 'rel_vital_patch') {
    G.maxHp += 7;
    G.hp = Math.min(G.maxHp, G.hp + 7);
  } else if (rid === 'rel_wang_draw') {
    G.maxHp = Math.max(1, Math.floor(G.maxHp * 0.6));
    G.hp = Math.min(G.hp, G.maxHp);
  } else if (rid === 'rel_wang_vault') {
    G.hp -= 30;
    G.wangPotionSlots = 3;
    while (G.potions.length < getMaxPotionSlots()) G.potions.push(null);
    for (let i = 0; i < getMaxPotionSlots(); i++) {
      if (!G.potions[i]) addPotionToBelt(rollPotionByRarity().id);
    }
  }
  return true;
}

function calcTungstenLoss(amt) {
  if (amt <= 0) return 0;
  return (G && G.relics && G.relics.includes('rel_tungsten_rod')) ? Math.max(0, amt - 1) : amt;
}

function rollRelicExact(rarity) {
  const pool = Object.values(GAME_DATA.relics).filter(r =>
    r.rarity === rarity && (!G || !G.relics.includes(r.id))
  );
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

function rollRelicByRarity(weights, rng = Math.random) {
  const owned = new Set(G ? G.relics : []);
  const allGeneral = Object.values(GAME_DATA.relics).filter(r =>
    (r.rarity === 'common' || r.rarity === 'uncommon' || r.rarity === 'rare') && weights[r.rarity] > 0 && !owned.has(r.id)
  );
  if (allGeneral.length === 0) return null;
  const roll = rng() * 100;
  const target = (roll < weights.rare) ? 'rare'
    : (roll < weights.rare + weights.uncommon) ? 'uncommon' : 'common';
  const exact = allGeneral.filter(r => r.rarity === target);
  const src = exact.length > 0 ? exact : allGeneral;
  return src[Math.floor(rng() * src.length)];
}

function getSeenPotionSet() {
  try {
    const raw = localStorage.getItem(SEEN_POTION_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch (e) { return new Set(); }
}

function markPotionsSeen(potionIds) {
  if (G?.tutorial) return;
  if (!potionIds || potionIds.length === 0) return;
  const set = getSeenPotionSet();
  let changed = false;
  potionIds.forEach(id => {
    if (id && GAME_DATA.potions[id] && !set.has(id)) { set.add(id); changed = true; }
  });
  if (changed) {
    try { localStorage.setItem(SEEN_POTION_KEY, JSON.stringify([...set])); } catch (e) {}
  }
}

function rollPotionByRarity(weights = { common: 65, uncommon: 25, rare: 10 }, excludeIds = []) {
  const excl = new Set(excludeIds || []);
  const all = Object.values(GAME_DATA.potions).filter(p => weights[p.rarity] > 0 && !excl.has(p.id));
  if (all.length === 0) return null;
  const roll = Math.random() * 100;
  const target = (roll < weights.rare) ? 'rare'
    : (roll < weights.rare + weights.uncommon) ? 'uncommon' : 'common';
  const exact = all.filter(p => p.rarity === target);
  const src = exact.length > 0 ? exact : all;
  return src[Math.floor(Math.random() * src.length)];
}

function getPotionSlotEmptySVG() {
  return `<svg viewBox="0 0 28 28" aria-hidden="true">
    <path d="M11 4 H17 V7.5 L20.8 14.5 C21.8 16.6 21.5 22 18.2 23.5 H9.8 C6.5 22 6.2 16.6 7.2 14.5 L11 7.5 Z"
          fill="none" stroke="rgba(148,163,184,0.42)" stroke-width="1.6" stroke-dasharray="2.5 2"/>
  </svg>`;
}

function getPotionSVG(p) {
  if (!p) return getPotionSlotEmptySVG();
  const c1 = p.color1 || '#38bdf8';
  const c2 = p.color2 || '#bae6fd';
  const rim = p.rarity === 'rare' ? '#fde047' : p.rarity === 'uncommon' ? '#7dd3fc' : '#e2e8f0';
  if (p.shape === 'round') {
    return `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="11" y="3" width="6" height="3.2" rx="1" fill="#b45309" stroke="#fde68a" stroke-width="0.9"/>
      <path d="M11.6 6.2 H16.4 V9.4 A7.6 7.6 0 1 1 11.6 9.4 Z" fill="rgba(15,23,42,0.72)" stroke="${rim}" stroke-width="1.4"/>
      <path d="M7.6 15.6 C9.6 14.3 18.4 17 20.4 15.6 A6.5 6.5 0 1 1 7.6 15.6 Z" fill="${c1}"/>
      <ellipse cx="11.2" cy="14.2" rx="1.6" ry="2.6" fill="${c2}" opacity="0.72" transform="rotate(-18 11.2 14.2)"/>
      <circle cx="15.8" cy="19.5" r="1.2" fill="${c2}" opacity="0.8"/>
    </svg>`;
  }
  if (p.shape === 'tall') {
    return `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="10.8" y="2.8" width="6.4" height="3" rx="1" fill="#92400e" stroke="#fde68a" stroke-width="0.9"/>
      <path d="M11.2 5.8 H16.8 V8.8 L19.2 11.8 V21.4 C19.2 23 17.8 24.2 16.2 24.2 H11.8 C10.2 24.2 8.8 23 8.8 21.4 V11.8 L11.2 8.8 Z"
            fill="rgba(15,23,42,0.72)" stroke="${rim}" stroke-width="1.4"/>
      <path d="M9.8 14.2 H18.2 V21.2 C18.2 22.3 17.3 23.2 16.1 23.2 H11.9 C10.7 23.2 9.8 22.3 9.8 21.2 Z" fill="${c1}"/>
      <rect x="11.1" y="15.2" width="1.9" height="6.2" rx="0.9" fill="${c2}" opacity="0.72"/>
    </svg>`;
  }
  if (p.shape === 'diamond') {
    return `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="11.2" y="2.6" width="5.6" height="3" rx="1" fill="#a16207" stroke="#fef08a" stroke-width="0.9"/>
      <path d="M12 5.6 H16 V8 L22.2 15.6 L14 24.6 L5.8 15.6 L12 8 Z"
            fill="rgba(15,23,42,0.72)" stroke="${rim}" stroke-width="1.4" stroke-linejoin="round"/>
      <polygon points="7.4,15.6 20.6,15.6 14,23.2" fill="${c1}"/>
      <polygon points="9.6,15.6 14,11.6 14,21.5" fill="${c2}" opacity="0.58"/>
    </svg>`;
  }
  if (p.shape === 'bottle') {
    return `<svg viewBox="0 0 28 28" aria-hidden="true">
      <rect x="10.5" y="2.8" width="7" height="3.2" rx="1.1" fill="#b45309" stroke="#fef08a" stroke-width="0.9"/>
      <path d="M11 6 H17 V9.2 C19.8 10 21 12.2 21 15 V20.8 C21 22.8 19.4 24.2 17.4 24.2 H10.6 C8.6 24.2 7 22.8 7 20.8 V15 C7 12.2 8.2 10 11 9.2 Z"
            fill="rgba(15,23,42,0.72)" stroke="${rim}" stroke-width="1.4"/>
      <path d="M8.1 14.8 H19.9 V20.6 C19.9 22 18.8 23.1 17.3 23.1 H10.7 C9.2 23.1 8.1 22 8.1 20.6 Z" fill="${c1}"/>
      <path d="M14 15.4 L15.2 18 L17.8 18.8 L15.2 19.6 L14 22.2 L12.8 19.6 L10.2 18.8 L12.8 18 Z" fill="${c2}" opacity="0.92"/>
    </svg>`;
  }
  // flask (Erlenmeyer)
  return `<svg viewBox="0 0 28 28" aria-hidden="true">
    <rect x="10.8" y="2.8" width="6.4" height="3" rx="1" fill="#92400e" stroke="#fde68a" stroke-width="0.9"/>
    <path d="M11.4 5.8 H16.6 V10.2 L22 20.8 C22.6 22.2 21.6 24 20 24 H8 C6.4 24 5.4 22.2 6 20.8 L11.4 10.2 Z"
          fill="rgba(15,23,42,0.72)" stroke="${rim}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M9.4 15.6 H18.6 L20.9 20.8 C21.3 21.8 20.6 22.9 19.5 22.9 H8.5 C7.4 22.9 6.7 21.8 7.1 20.8 Z" fill="${c1}"/>
    <circle cx="12.2" cy="19.6" r="1.4" fill="${c2}" opacity="0.88"/>
    <circle cx="16.4" cy="20.4" r="1.1" fill="${c2}" opacity="0.72"/>
  </svg>`;
}

function getSeenEnemySet() {
  try {
    const raw = localStorage.getItem(SEEN_ENEMY_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch (e) { return new Set(); }
}

function markEnemiesSeen(enemyIds) {
  if (G?.tutorial) return;
  if (!enemyIds || enemyIds.length === 0) return;
  const set = getSeenEnemySet();
  let changed = false;
  enemyIds.forEach(id => {
    if (id && GAME_DATA.enemies.some(e => e.id === id) && !set.has(id)) { set.add(id); changed = true; }
  });
  if (changed) {
    try { localStorage.setItem(SEEN_ENEMY_KEY, JSON.stringify([...set])); } catch (e) {}
  }
}

function potionCapacity(run) {
  return (run?.ascension >= 2 ? 2 : 3) + (run?.wangPotionSlots ?? 0);
}

function getMaxPotionSlots() {
  return potionCapacity(G);
}

function addPotionToBelt(potionId) {
  if (!G || !GAME_DATA.potions[potionId]) return false;
  const maxSlots = getMaxPotionSlots();
  if (!Array.isArray(G.potions)) G.potions = Array(maxSlots).fill(null);
  while (G.potions.length < maxSlots) G.potions.push(null);
  if (G.potions.length > maxSlots) G.potions = G.potions.slice(0, maxSlots);
  const emptyIdx = G.potions.findIndex(x => !x);
  if (emptyIdx < 0) return false;
  G.potions[emptyIdx] = potionId;
  markPotionsSeen([potionId]);
  return true;
}

function closePotionMenu() {
  openPotionMenuSlot = null;
  const menu = document.getElementById('potion-menu');
  if (menu) menu.classList.remove('show');
}

let _dragArrowEls = null;
function ensureDragArrowNodes() {
  const svg = document.getElementById('drag-arrow-svg');
  if (!svg) return null;
  if (_dragArrowEls && _dragArrowEls.svg === svg && svg.contains(_dragArrowEls.path)) return _dragArrowEls;
  svg.innerHTML = '';
  const ns = 'http://www.w3.org/2000/svg';
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke-linecap', 'round');
  const poly = document.createElementNS(ns, 'polygon');
  svg.appendChild(path);
  svg.appendChild(poly);
  _dragArrowEls = { svg, path, poly };
  return _dragArrowEls;
}

function clearDragArrowSVG() {
  if (_dragArrowEls) {
    _dragArrowEls.path.setAttribute('d', '');
    _dragArrowEls.poly.setAttribute('points', '');
    _dragArrowEls.svg.style.display = 'none';
  }
}

function renderDragArrowSVG(x1, y1, mx, my, x2, y2, locked, dash = '14 10') {
  const els = ensureDragArrowNodes();
  if (!els) return;
  const col = locked ? '#ef4444' : '#fde047';
  const ang = Math.atan2(y2 - my, x2 - mx);
  const headLen = 22;
  const ax1 = x2 - headLen * Math.cos(ang - 0.45);
  const ay1 = y2 - headLen * Math.sin(ang - 0.45);
  const ax2 = x2 - headLen * Math.cos(ang + 0.45);
  const ay2 = y2 - headLen * Math.sin(ang + 0.45);
  els.svg.style.display = 'block';
  els.path.setAttribute('d', `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`);
  els.path.setAttribute('stroke', col);
  els.path.setAttribute('stroke-width', locked ? '7' : '5');
  els.path.setAttribute('stroke-dasharray', dash);
  els.poly.setAttribute('points', `${x2.toFixed(1)},${y2.toFixed(1)} ${ax1.toFixed(1)},${ay1.toFixed(1)} ${ax2.toFixed(1)},${ay2.toFixed(1)}`);
  els.poly.setAttribute('fill', col);
}

function drawPotionThrowArrow(x1, y1, x2, y2, locked) {
  const mx = (x1 + x2) / 2;
  const my = Math.max(22, Math.min(y1, y2) + Math.abs(y2 - y1) * 0.14);
  renderDragArrowSVG(x1, y1, mx, my, x2, y2, locked, '12 9');
}

function cancelPotionDragOnRightClick(ev) {
  if (activePotionDrag) {
    ev.preventDefault();
    cancelPotionDrag();
  }
}

function cancelPotionDrag() {
  if (!activePotionDrag) return;
  if (activePotionDrag.rafId) cancelAnimationFrame(activePotionDrag.rafId);
  if (activePotionDrag.btnEl) activePotionDrag.btnEl.classList.remove('dragging-source');
  if (activePotionDrag.started) {
    const gw = document.getElementById('drag-ghost-wrap');
    if (gw) gw.innerHTML = '';
    clearDragArrowSVG();
    const dz = document.getElementById('drag-drop-zone');
    if (dz) dz.classList.remove('show', 'hot');
    const banner = document.getElementById('potion-target-banner');
    if (banner && pendingPotionSlot === null) banner.classList.remove('show');
    document.querySelectorAll('.enemy-unit').forEach(el => {
      el.classList.remove('drop-hover');
      if (pendingPotionSlot === null) el.classList.remove('potion-targetable');
    });
  }
  window.removeEventListener('pointermove', updatePotionDrag);
  window.removeEventListener('pointerup', finishPotionDrag);
  window.removeEventListener('pointercancel', cancelPotionDrag);
  window.removeEventListener('contextmenu', cancelPotionDragOnRightClick);
  activePotionDrag = null;
}

function beginPotionPointerDown(ev, slotIdx, btnEl) {
  if (G?.tutorial && G.tutorial.phase !== 'practice') return;
  if (ev.button !== 0 || isBusy || activeDrag || !G || !Array.isArray(G.potions) || !G.potions[slotIdx]) return;
  const p = GAME_DATA.potions[G.potions[slotIdx]];
  if (!p || p.target === 'passive') return;
  const inCombat = (currentScreenId === 'scr-combat' && !!G.combat);
  if (!inCombat && !p.outOfCombat) return;

  ev.preventDefault();
  const r = btnEl.getBoundingClientRect();
  activePotionDrag = {
    slotIdx, p, btnEl, inCombat, fromMenu: false,
    startX: ev.clientX, startY: ev.clientY,
    curX: ev.clientX, curY: ev.clientY,
    originX: r.left + r.width / 2,
    originY: r.top + r.height / 2,
    started: false, ghost: null,
    hoveredEnemyIdx: -1, inUseZone: false
  };
  window.addEventListener('pointermove', updatePotionDrag);
  window.addEventListener('pointerup', finishPotionDrag);
  window.addEventListener('pointercancel', cancelPotionDrag);
  window.addEventListener('contextmenu', cancelPotionDragOnRightClick);
}

function beginPotionMenuDrag(ev, slotIdx) {
  if (G?.tutorial && G.tutorial.phase !== 'practice') return;
  if (ev.button !== 0 || isBusy || activeDrag || !G || !Array.isArray(G.potions) || !G.potions[slotIdx]) return;
  const p = GAME_DATA.potions[G.potions[slotIdx]];
  const inCombat = (currentScreenId === 'scr-combat' && !!G.combat);
  if (!p || p.target !== 'enemy' || !inCombat) return;

  ev.preventDefault();
  ev.stopPropagation();
  const beltBtns = document.querySelectorAll('#tb-potions .pot-slot');
  const slotBtn = beltBtns[slotIdx] || null;
  const r = slotBtn ? slotBtn.getBoundingClientRect() : ev.currentTarget.getBoundingClientRect();
  activePotionDrag = {
    slotIdx, p, btnEl: slotBtn, inCombat: true, fromMenu: true,
    startX: ev.clientX, startY: ev.clientY,
    curX: ev.clientX, curY: ev.clientY,
    originX: r.left + r.width / 2,
    originY: r.top + r.height / 2,
    started: false, ghost: null,
    hoveredEnemyIdx: -1, inUseZone: false
  };
  window.addEventListener('pointermove', updatePotionDrag);
  window.addEventListener('pointerup', finishPotionDrag);
  window.addEventListener('pointercancel', cancelPotionDrag);
  window.addEventListener('contextmenu', cancelPotionDragOnRightClick);
}

function flushPotionDragFrame() {
  if (!activePotionDrag) return;
  activePotionDrag.rafId = 0;
  const { p, inCombat, originX, originY, curX, curY, pointerType, ghost, enemyRects, topH } = activePotionDrag;
  const touchLift = (pointerType === 'touch') ? 26 : 0;
  if (ghost) {
    ghost.style.left = curX + 'px';
    ghost.style.top = (curY - touchLift) + 'px';
  }
  if (p.target === 'enemy' && inCombat) {
    const hitIdx = hitTestCachedEnemies(enemyRects || [], curX, curY);
    if (hitIdx !== activePotionDrag.hoveredEnemyIdx) {
      if (activePotionDrag.hoveredEnemyEl) activePotionDrag.hoveredEnemyEl.classList.remove('drop-hover');
      activePotionDrag.hoveredEnemyIdx = hitIdx;
      const entry = (hitIdx >= 0) ? (enemyRects || []).find(r => r.idx === hitIdx) : null;
      activePotionDrag.hoveredEnemyEl = entry ? entry.el : null;
      if (activePotionDrag.hoveredEnemyEl) activePotionDrag.hoveredEnemyEl.classList.add('drop-hover');
      if (ghost) ghost.classList.toggle('locked', hitIdx >= 0);
    }
    drawPotionThrowArrow(originX, originY, curX, curY, hitIdx >= 0);
  } else {
    const inZone = (curY > (topH || 46) + 30);
    if (inZone !== activePotionDrag.inUseZone) {
      activePotionDrag.inUseZone = inZone;
      const dz = document.getElementById('drag-drop-zone');
      if (dz) dz.classList.toggle('hot', inZone);
      if (ghost) ghost.classList.toggle('ready', inZone);
    }
  }
}

function updatePotionDrag(e) {
  if (!activePotionDrag) return;
  activePotionDrag.curX = e.clientX;
  activePotionDrag.curY = e.clientY;
  activePotionDrag.pointerType = e.pointerType || 'mouse';
  const { p, btnEl, inCombat, fromMenu } = activePotionDrag;

  if (!activePotionDrag.started) {
    const thresh = fromMenu ? 6 : 8;
    if (Math.hypot(e.clientX - activePotionDrag.startX, e.clientY - activePotionDrag.startY) < thresh) return;
    activePotionDrag.started = true;
    closePotionMenu();
    hideInfoPopup();
    cancelPotionTarget(true);
    if (btnEl) btnEl.classList.add('dragging-source');

    const ghost = document.createElement('div');
    ghost.className = 'potion-drag-ghost';
    ghost.innerHTML = `<div class="pdg-orb">${getPotionSVG(p)}</div><div class="pdg-name">${p.name}</div>`;
    const gw = document.getElementById('drag-ghost-wrap');
    if (gw) { gw.innerHTML = ''; gw.appendChild(ghost); }
    activePotionDrag.ghost = ghost;
    activePotionDrag.enemyRects = (p.target === 'enemy' && inCombat) ? cacheEnemyHitRects() : [];
    const topEl = document.getElementById('sts-topbar');
    activePotionDrag.topH = topEl ? topEl.getBoundingClientRect().bottom : 46;
    activePotionDrag.hoveredEnemyEl = null;

    const banner = document.getElementById('potion-target-banner');
    if (p.target === 'enemy' && inCombat) {
      G.combat.enemies.forEach(en => {
        if (isEnemyTargetable(en)) {
          const u = document.getElementById('enemy-' + en.uid);
          if (u) u.classList.add('potion-targetable');
        }
      });
      if (banner) {
        banner.textContent = `🎯 拖曳至目標敵人放開以投擲【${p.name}】（移開或右鍵取消）`;
        banner.classList.add('show');
      }
    } else {
      if (banner) {
        banner.textContent = `🧪 拖曳至下方區域放開以使用【${p.name}】（移回頂部或右鍵取消）`;
        banner.classList.add('show');
      }
      if (inCombat) {
        const dz = document.getElementById('drag-drop-zone');
        if (dz) dz.classList.add('show');
      }
    }
    flushPotionDragFrame();
    return;
  }

  if (!activePotionDrag.rafId) {
    activePotionDrag.rafId = requestAnimationFrame(flushPotionDragFrame);
  }
}

function finishPotionDrag(e) {
  if (!activePotionDrag) return;
  const { started, slotIdx, p, btnEl, inCombat, fromMenu, hoveredEnemyIdx, inUseZone } = activePotionDrag;
  cancelPotionDrag();
  suppressPotionClickUntil = Date.now() + 280;

  if (!started) {
    if (fromMenu) {
      closePotionMenu();
      startPotionAimMode(slotIdx, e.clientX, e.clientY);
    } else if (btnEl) {
      if (openPotionMenuSlot === slotIdx) closePotionMenu();
      else openPotionMenu(slotIdx, btnEl);
    }
    return;
  }

  if (p.target === 'enemy' && inCombat) {
    const finalIdx = (hoveredEnemyIdx >= 0) ? hoveredEnemyIdx : findEnemyAtPoint(e.clientX, e.clientY);
    if (finalIdx >= 0) executePotionEffect(slotIdx, finalIdx);
  } else if (inUseZone) {
    executePotionEffect(slotIdx, -1);
  }
}

function onPotionAimPointerMove(e) {
  if (!potionAimActive || pendingPotionSlot === null || !G || !G.combat) return;
  const p = GAME_DATA.potions[G.potions[pendingPotionSlot]];
  if (!p) { cancelPotionTarget(); return; }
  const touchLift = (e.pointerType === 'touch') ? 26 : 0;
  if (!potionAimGhost) {
    const ghost = document.createElement('div');
    ghost.className = 'potion-drag-ghost';
    ghost.innerHTML = `<div class="pdg-orb">${getPotionSVG(p)}</div><div class="pdg-name">${p.name}</div>`;
    const gw = document.getElementById('drag-ghost-wrap');
    if (gw) { gw.innerHTML = ''; gw.appendChild(ghost); }
    potionAimGhost = ghost;
  }
  potionAimGhost.style.left = e.clientX + 'px';
  potionAimGhost.style.top = (e.clientY - touchLift) + 'px';

  const hitIdx = findEnemyAtPoint(e.clientX, e.clientY);
  document.querySelectorAll('.enemy-unit').forEach(el => el.classList.remove('drop-hover'));
  if (hitIdx >= 0) {
    const en = G.combat.enemies[hitIdx];
    const el = en ? document.getElementById('enemy-' + en.uid) : null;
    if (el) el.classList.add('drop-hover');
  }
  potionAimGhost.classList.toggle('locked', hitIdx >= 0);
  drawPotionThrowArrow(potionAimOrigin.x, potionAimOrigin.y, e.clientX, e.clientY, hitIdx >= 0);
}

function onPotionAimPointerDown(e) {
  if (!potionAimActive || pendingPotionSlot === null) return;
  if (e.button !== 0) { cancelPotionTarget(); return; }
  if (e.target && e.target.closest('#potion-target-banner, .pot-slot')) return;
  e.preventDefault();
  potionAimPointerDown = true;
  onPotionAimPointerMove(e);
}

function onPotionAimPointerUp(e) {
  if (!potionAimActive || pendingPotionSlot === null || !potionAimPointerDown) return;
  potionAimPointerDown = false;
  const slotIdx = pendingPotionSlot;
  const hitIdx = findEnemyAtPoint(e.clientX, e.clientY);
  cancelPotionTarget();
  if (hitIdx >= 0) {
    executePotionEffect(slotIdx, hitIdx);
  }
}

function startPotionAimMode(slotIdx, initX = null, initY = null) {
  if (!G || !G.combat || !Array.isArray(G.potions) || !G.potions[slotIdx]) return;
  const p = GAME_DATA.potions[G.potions[slotIdx]];
  if (!p || p.target !== 'enemy') return;
  const aliveIdx = G.combat.enemies.map((e, i) => isEnemyTargetable(e) ? i : -1).filter(i => i >= 0);
  if (aliveIdx.length === 0) return;

  cancelPotionTarget();
  pendingPotionSlot = slotIdx;
  potionAimActive = true;
  potionAimPointerDown = false;
  const beltBtns = document.querySelectorAll('#tb-potions .pot-slot');
  const slotBtn = beltBtns[slotIdx] || null;
  if (slotBtn) {
    const r = slotBtn.getBoundingClientRect();
    potionAimOrigin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  } else {
    potionAimOrigin = { x: window.innerWidth * 0.35, y: 24 };
  }

  const banner = document.getElementById('potion-target-banner');
  if (banner) {
    banner.textContent = `🎯 請拖曳瞄準 1 名敵人放開以投擲【${p.name}】（點此或右鍵取消）`;
    banner.classList.add('show');
  }
  renderPotionBelt();
  renderCombat();
  window.addEventListener('pointerdown', onPotionAimPointerDown);
  window.addEventListener('pointermove', onPotionAimPointerMove);
  window.addEventListener('pointerup', onPotionAimPointerUp);
  window.addEventListener('pointercancel', cancelPotionTarget);
  if (typeof initX === 'number' && typeof initY === 'number') {
    onPotionAimPointerMove({ clientX: initX, clientY: initY, pointerType: 'mouse' });
  }
}

function cancelPotionTarget(keepDrag = false) {
  if (!keepDrag) cancelPotionDrag();
  if (potionAimActive) {
    potionAimActive = false;
    potionAimPointerDown = false;
    potionAimGhost = null;
    window.removeEventListener('pointerdown', onPotionAimPointerDown);
    window.removeEventListener('pointermove', onPotionAimPointerMove);
    window.removeEventListener('pointerup', onPotionAimPointerUp);
    window.removeEventListener('pointercancel', cancelPotionTarget);
    const gw = document.getElementById('drag-ghost-wrap');
    if (gw && !activeDrag && !activePotionDrag) gw.innerHTML = '';
    const svg = document.getElementById('drag-arrow-svg');
    if (svg && !activeDrag && !activePotionDrag) svg.innerHTML = '';
  }
  pendingPotionSlot = null;
  const banner = document.getElementById('potion-target-banner');
  if (banner) banner.classList.remove('show');
  document.querySelectorAll('.enemy-unit').forEach(el => el.classList.remove('potion-targetable', 'drop-hover'));
  document.querySelectorAll('.pot-slot').forEach(el => el.classList.remove('active-target'));
}

let _lastPotionBeltSig = '';
function renderPotionBelt() {
  const wrap = document.getElementById('tb-potions');
  if (!wrap || !G) return;
  const maxSlots = getMaxPotionSlots();
  if (!Array.isArray(G.potions)) G.potions = Array(maxSlots).fill(null);
  while (G.potions.length < maxSlots) G.potions.push(null);
  if (G.potions.length > maxSlots) G.potions = G.potions.slice(0, maxSlots);
  const sig = G.potions.map(p => p || '_').join(',') + '|' + maxSlots + '|' + pendingPotionSlot;
  if (sig === _lastPotionBeltSig && wrap.children.length === maxSlots) return;
  _lastPotionBeltSig = sig;
  wrap.title = `藥水欄位（共 ${maxSlots} 欄${maxSlots < 3 ? ' · 進階 Lv.2 腰帶緊縮' : ''}）`;
  wrap.innerHTML = '';
  for (let i = 0; i < maxSlots; i++) {
    const pid = G.potions[i];
    const p = pid ? GAME_DATA.potions[pid] : null;
    const btn = document.createElement('button');
    btn.className = 'pot-slot' + (p ? ` filled pr-${p.rarity}` : '') + (pendingPotionSlot === i ? ' active-target' : '');
    btn.innerHTML = p ? getPotionSVG(p) : getPotionSlotEmptySVG();
    if (p) {
      btn.draggable = false;
      btn.title = `${p.name}（${POTION_RAR_ZH[p.rarity]}）：${p.desc}`;
      btn.addEventListener('pointerdown', ev => beginPotionPointerDown(ev, i, btn));
      btn.onclick = (ev) => {
        ev.stopPropagation();
        if (Date.now() < suppressPotionClickUntil) return;
        if (openPotionMenuSlot === i) { closePotionMenu(); return; }
        openPotionMenu(i, btn);
      };
      btn.onmouseenter = () => {
        if (activeDrag || activePotionDrag || openPotionMenuSlot !== null) return;
        const pop = document.getElementById('sts-info-popup');
        const dragHint = p.target === 'passive' ? '' : (p.target === 'enemy' ? '<div style="margin-top:4px;font-size:0.74rem;color:#fde047;">🎯 可直接拖曳至敵人投擲，或點擊開啟選單</div>' : '<div style="margin-top:4px;font-size:0.74rem;color:#7dd3fc;">🧪 可直接向下拖曳使用，或點擊開啟選單</div>');
        pop.innerHTML = `
          <div class="sts-tip-card">
            <div class="sts-tip-title"><span>${p.name}</span><span class="pot-rar-tag pt-${p.rarity}">${POTION_RAR_ZH[p.rarity]}</span></div>
            <div class="sts-tip-body">${p.desc}${dragHint}</div>
          </div>`;
        positionInfoPopup(btn.getBoundingClientRect());
      };
      btn.onmouseleave = hideInfoPopup;
    } else {
      btn.title = `空藥水欄（${i + 1}/${maxSlots}）`;
    }
    wrap.appendChild(btn);
  }
}

function openPotionMenu(slotIdx, anchorEl) {
  if (!G || !G.potions[slotIdx]) return;
  hideInfoPopup();
  cancelPotionTarget();
  const p = GAME_DATA.potions[G.potions[slotIdx]];
  const inCombat = (currentScreenId === 'scr-combat' && !!G.combat);
  const tutorialLocked = G.tutorial && G.tutorial.phase !== 'practice';
  const canUse = !tutorialLocked && p.target !== 'passive' && (inCombat || p.outOfCombat);
  const actionTxt = p.target === 'passive' ? '被動觸發'
    : (p.target === 'enemy' ? '🎯 拖曳投擲' : '🧪 飲用');
  const hint = p.target === 'passive' ? ''
    : (tutorialLocked ? '<p>完成第一回合後即可練習使用藥水。</p>'
    : !canUse ? '<div style="font-size:0.74rem;color:#94a3b8;margin-bottom:8px;">（僅限戰鬥中使用）</div>'
    : (p.target === 'enemy' ? '<div style="font-size:0.74rem;color:#fde047;margin-bottom:8px;">按住「拖曳投擲」或直接從上方拖曳藥水至目標敵人放開</div>' : ''));

  const menu = document.getElementById('potion-menu');
  const useAttr = (canUse && p.target === 'enemy')
    ? `style="touch-action:none;" onpointerdown="beginPotionMenuDrag(event, ${slotIdx})"`
    : `onclick="usePotionSlot(${slotIdx})"`;
  menu.innerHTML = `
    <div class="pm-head">
      <div class="pm-ico">${getPotionSVG(p)}</div>
      <div>
        <div class="pm-title">${p.name}</div>
        <span class="pot-rar-tag pt-${p.rarity}" style="margin-left:0;margin-top:2px;">${POTION_RAR_ZH[p.rarity]}</span>
      </div>
    </div>
    <div class="pm-desc">${p.desc}</div>
    ${hint}
    <div class="pm-btns">
      <button class="action-btn primary" ${canUse ? '' : 'disabled'} ${useAttr}>${actionTxt}</button>
      ${G.tutorial ? '' : `<button class="action-btn danger" onclick="discardPotionSlot(${slotIdx})">🗑️ 丟棄</button>`}
    </div>
  `;
  const r = anchorEl.getBoundingClientRect();
  const left = Math.max(8, Math.min(window.innerWidth - 268, r.left - 32));
  menu.style.left = left + 'px';
  menu.style.top = (r.bottom + 8) + 'px';
  menu.classList.add('show');
  openPotionMenuSlot = slotIdx;
}

function discardPotionSlot(slotIdx) {
  if (!G || !Array.isArray(G.potions)) return;
  G.potions[slotIdx] = null;
  closePotionMenu();
  cancelPotionTarget();
  updateTopBar();
  if (currentScreenId === 'scr-shop') renderShop();
  if (currentScreenId === 'scr-loot') renderLootList();
}

function usePotionSlot(slotIdx) {
  if (!G || !Array.isArray(G.potions) || !G.potions[slotIdx]) return;
  const p = GAME_DATA.potions[G.potions[slotIdx]];
  closePotionMenu();
  if (p.target === 'passive') return;
  const inCombat = (currentScreenId === 'scr-combat' && !!G.combat);
  if (!inCombat && !p.outOfCombat) return;
  if (inCombat && isBusy) return;

  if (p.target === 'enemy') {
    startPotionAimMode(slotIdx);
    return;
  }
  executePotionEffect(slotIdx, -1);
}

async function executePotionEffect(slotIdx, targetEnemyIdx = -1) {
  if (G?.tutorial && G.tutorial.phase !== 'practice') return;
  if (!G || !Array.isArray(G.potions) || !G.potions[slotIdx]) return;
  const p = GAME_DATA.potions[G.potions[slotIdx]];
  const inCombat = (currentScreenId === 'scr-combat' && !!G.combat);
  if (inCombat && isBusy) return;

  cancelPotionTarget();
  G.potions[slotIdx] = null;
  updateTopBar();

  if (!inCombat) {
    if (p.id === 'pot_regen') {
      const healAmt = Math.max(1, Math.round(G.maxHp * 0.15));
      G.hp = Math.min(G.maxHp, G.hp + healAmt);
      updateTopBar();
      if (currentScreenId === 'scr-shop') renderShop();
      if (currentScreenId === 'scr-loot') renderLootList();
    }
    return;
  }

  const C = G.combat;
  const token = actionToken;
  isBusy = true;
  const hEl = document.getElementById('hero-unit');
  const tgt = (targetEnemyIdx >= 0) ? C.enemies[targetEnemyIdx] : C.enemies.find(isEnemyTargetable);
  if (p.target === 'enemy' && targetEnemyIdx >= 0) faceFlank(C, tgt);
  let drawCount = 0;

  if (p.id === 'pot_fire' && isEnemyTargetable(tgt)) {
    if (tgt.hp > 0) hitEnemy(tgt, 18);
    else popUnitText(document.getElementById('enemy-' + tgt.uid), '核心無敵', '#93c5fd');
  } else if (p.id === 'pot_block') {
    gainPlayerBlock(C, 12);
    pulseAura(hEl, 'aura-pulse-blue');
    popUnitText(hEl, '🧪 +12盾', '#38bdf8');
  } else if (p.id === 'pot_swift') {
    drawCount = 3;
    popUnitText(hEl, '🧪 抽 3 張!', '#2dd4bf');
  } else if (p.id === 'pot_energy') {
    C.energy += 2;
    pulseAura(hEl, 'aura-pulse-gold');
    popUnitText(hEl, '⚡ +2 能量!', '#fde047');
  } else if (p.id === 'pot_weak' && isEnemyTargetable(tgt)) {
    if (applyEnemyDebuff(tgt, 'weak', 3)) {
      const eEl = document.getElementById('enemy-' + tgt.uid);
      if (eEl) { pulseAura(eEl, 'aura-pulse-purple'); popUnitText(eEl, '虛弱 +3', '#d8b4fe'); }
    }
  } else if (p.id === 'pot_vuln' && isEnemyTargetable(tgt)) {
    if (applyEnemyDebuff(tgt, 'vuln', 3)) {
      const eEl = document.getElementById('enemy-' + tgt.uid);
      if (eEl) { pulseAura(eEl, 'aura-pulse-gold'); popUnitText(eEl, '易傷 +3', '#fdba74'); }
    }
  } else if (p.id === 'pot_explosive') {
    C.enemies.forEach(e => { if (e.hp > 0) hitEnemy(e, 10); });
  } else if (p.id === 'pot_strength') {
    C.bonusStr += 2;
    pulseAura(hEl, 'aura-pulse-gold');
    popUnitText(hEl, '💪 力量 +2', '#fbbf24');
  } else if (p.id === 'pot_regen') {
    const healAmt = Math.max(1, Math.round(G.maxHp * 0.15));
    G.hp = Math.min(G.maxHp, G.hp + healAmt);
    pulseAura(hEl, 'aura-pulse-blue');
    popUnitText(hEl, `💚 +${healAmt} HP`, '#4ade80');
  } else if (p.id === 'pot_cleanse') {
    const removedSt = C.hand.filter(x => x.type === 'status');
    C.hand = C.hand.filter(x => x.type !== 'status');
    removedSt.forEach((st, i) => exhaustCard(st, true, window.innerWidth * 0.5 + (i - (removedSt.length - 1) / 2) * 110, window.innerHeight * 0.66, i * 85));
    C.artifact += 1;
    gainPlayerBlock(C, 6);
    pulseAura(hEl, 'aura-pulse-blue');
    popUnitText(hEl, '✨ +1人工製品 +6盾', '#7dd3fc');
  } else if (p.id === 'pot_memory') {
    drawCount = 2;
    pulseAura(hEl, 'aura-pulse-purple');
  } else if (p.id === 'pot_blessing') {
    let cnt = 0;
    C.hand.forEach(c => {
      if (!c.upgraded && c.type !== 'status' && c.type !== 'curse') { upgradeCardObj(c); cnt++; }
    });
    pulseAura(hEl, 'aura-pulse-gold');
    popUnitText(hEl, `⚒️ 手牌鍛造 ×${cnt}`, '#fde047');
  } else if (p.id === 'pot_overclock') {
    C.energy += 2;
    C.nextAtkBonus += 6;
    drawCount = 2;
    pulseAura(hEl, 'aura-pulse-gold');
    popUnitText(hEl, '⚡ 超頻 +2能 +6攻', '#fde047');
  } else if (p.id === 'pot_aegis') {
    gainPlayerBlock(C, 15);
    C.artifact += 1;
    C.bonusStr += 2;
    pulseAura(hEl, 'aura-pulse-gold');
    popUnitText(hEl, '🛡️ +15盾 +1人工製品 +2力', '#fde047');
  } else if (p.id === 'pot_ghost') {
    C.intangible += 1;
    pulseAura(hEl, 'aura-pulse-purple');
    popUnitText(hEl, '👻 無實體 +1!', '#e2e8f0');
  } else if (p.id === 'pot_artifact') {
    C.artifact += 1;
    drawCount = 1;
    pulseAura(hEl, 'aura-pulse-gold');
    popUnitText(hEl, '⚙️ 人工製品 +1!', '#fde047');
  }

  renderCombat();
  if (C.pendingCardDraw > 0) {
    drawCount += C.pendingCardDraw;
    C.pendingCardDraw = 0;
  }
  if (drawCount > 0) {
    await drawCardsAnimated(drawCount, token);
    if (token !== actionToken) return;
    if (p.id === 'pot_memory') {
      const cands = C.hand.filter(c => c.type !== 'status' && c.type !== 'curse' && c.cost > 0);
      const pool = cands.length > 0 ? cands : C.hand.filter(c => c.type !== 'status' && c.type !== 'curse');
      if (pool.length > 0) {
        const pick = pool[Math.floor((C.combatRng ? C.combatRng() : Math.random()) * pool.length)];
        pick.cost = 0;
        popUnitText(hEl, `🧪 ${pick.name} 0費!`, '#a5b4fc');
        renderCombat();
      }
    }
  }

  if (allEnemiesDefeated(C.enemies)) {
    await sleep(300);
    if (token !== actionToken) return;
    isBusy = false;
    winCombat();
    return;
  }
  isBusy = false;
}

function trySaveFromDeath(hEl) {
  if (!G || G.hp > 0) return false;
  const C = G.combat;
  if (C && G.relics.includes('rel_phoenix') && !C.phoenixUsed) {
    C.phoenixUsed = true;
    G.hp = Math.max(1, Math.round(G.maxHp * 0.25));
    gainPlayerBlock(C, 10);
    showHeroEffectAnim('備份鳳凰羽', `免死並回復 ${G.hp} HP +10盾`, 'block');
    pulseAura(hEl, 'aura-pulse-gold');
    return true;
  }
  const fi = Array.isArray(G.potions) ? G.potions.indexOf('pot_fairy') : -1;
  if (fi >= 0) {
    G.potions[fi] = null;
    const healAmt = Math.max(1, Math.round(G.maxHp * 0.30));
    G.hp = healAmt;
    showHeroEffectAnim('精靈瓶觸發', `免死並回復 ${healAmt} HP`, 'block');
    pulseAura(hEl, 'aura-pulse-gold');
    updateTopBar();
    return true;
  }
  return false;
}

document.addEventListener('click', (ev) => {
  const menu = document.getElementById('potion-menu');
  if (menu && menu.classList.contains('show') && !menu.contains(ev.target) && !ev.target.closest('.pot-slot')) {
    closePotionMenu();
  }
});
document.addEventListener('contextmenu', (ev) => {
  if (pendingPotionSlot !== null) { ev.preventDefault(); cancelPotionTarget(); }
});

function openCompendiumFromSettings() {
  closeSettingsModal();
  openCompendiumModal(G ? G.hero.id : 'DES', 'cards');
}

function openCompendiumModal(defaultHero = 'DES', mode = 'cards') {
  activeCompTab = defaultHero || 'DES';
  activeCompMode = mode || 'cards';
  document.getElementById('chk-comp-upgrade').checked = false;
  switchCompMode(activeCompMode);
  document.getElementById('compendium-modal').classList.add('open');
}

function switchCompMode(mode) {
  activeCompMode = mode;
  document.getElementById('comp-mode-cards').classList.toggle('active', mode === 'cards');
  document.getElementById('comp-mode-relics').classList.toggle('active', mode === 'relics');
  document.getElementById('comp-mode-potions').classList.toggle('active', mode === 'potions');
  document.getElementById('comp-mode-enemies').classList.toggle('active', mode === 'enemies');
  document.getElementById('comp-cards-pane').style.display = (mode === 'cards') ? 'block' : 'none';
  document.getElementById('comp-relics-pane').style.display = (mode === 'relics') ? 'block' : 'none';
  document.getElementById('comp-potions-pane').style.display = (mode === 'potions') ? 'block' : 'none';
  document.getElementById('comp-enemies-pane').style.display = (mode === 'enemies') ? 'block' : 'none';
  if (mode === 'cards') renderCompendium();
  else if (mode === 'relics') renderRelicEncyclopedia();
  else if (mode === 'potions') renderPotionEncyclopedia();
  else renderEnemyEncyclopedia();
}

function renderEnemyEncyclopedia() {
  const seen = getSeenEnemySet();
  const all = GAME_DATA.enemies;
  const seenCnt = all.filter(e => seen.has(e.id)).length;
  document.getElementById('comp-enemy-progress').textContent =
    `已遭遇 ${seenCnt} / ${all.length} 種敵人（尚有 ${all.length - seenCnt} 種未遭遇）`;

  const tiers = [
    { keys: ['easy'],               label: '💀 普通弱怪（前 3 戰遇敵池）', color: '#4ade80' },
    { keys: ['hard'],               label: '💀 普通強怪（第 4 戰起遇敵池）', color: '#fb923c' },
    { keys: ['elite'],              label: '😈 精英強敵（3 精英池不連出）', color: '#f87171' },
    { keys: ['boss', 'final_boss'], label: '👑 尖塔首領與最終試煉', color: '#facc15' }
  ];

  const container = document.getElementById('comp-enemies-list');
  container.innerHTML = '';

  tiers.forEach(t => {
    const list = all.filter(e => t.keys.includes(e.tier));
    const sec = document.createElement('div');
    sec.className = 'relic-tier-sec';
    sec.innerHTML = `<div class="relic-tier-title" style="border-left-color:${t.color};color:${t.color};">${t.label}（${list.filter(e => seen.has(e.id)).length}/${list.length}）</div>`;
    const grid = document.createElement('div');
    grid.className = 'enemy-enc-grid';

    list.forEach(e => {
      const isSeen = seen.has(e.id);
      const item = document.createElement('div');
      item.className = 'enemy-enc-item' + (isSeen ? '' : ' unseen');
      const tr = ENEMY_TRAIT_INFO[e.behavior];
      const skillDesc = ENEMY_SKILL_SUMMARY[e.behavior] || (tr ? tr.desc : '');
      if (isSeen) {
        item.innerHTML = `
          <div class="enemy-enc-art">${getEnemySpriteSVG(e.art)}</div>
          <div style="flex:1;min-width:0;">
            <div style="font-weight:900;font-size:0.95rem;color:#fef3c7;">
              ${e.name}<span class="enemy-tier-tag et-${e.tier}">${ENEMY_TIER_ZH[e.tier] || e.tier}</span>
            </div>
            <div class="enemy-enc-stats">
              <span class="enemy-stat-chip">❤️ 基礎生命 ${e.baseHp}</span>
              <span class="enemy-stat-chip">⚔️ 基礎攻擊 ${e.baseAtk}</span>
              <span class="enemy-stat-chip">🛡️ 基礎格擋 ${e.baseBlk}</span>
              ${e.initArtifact > 0 ? `<span class="enemy-stat-chip" style="border-color:#eab308;color:#fde047;">⚙️ 人工製品 ×${e.initArtifact}</span>` : ''}
            </div>
            ${tr ? `<div style="font-size:0.78rem;color:#fde68a;font-weight:800;margin-bottom:2px;">${tr.icon} 特性：${tr.title}</div>` : ''}
            <div style="font-size:0.78rem;color:#cbd5e1;line-height:1.45;">${skillDesc}</div>
          </div>`;
      } else {
        item.innerHTML = `
          <div class="enemy-enc-art">${getEnemySpriteSVG(e.art)}</div>
          <div style="flex:1;min-width:0;">
            <div style="font-weight:900;font-size:0.95rem;color:#94a3b8;">
              ？？？<span class="enemy-tier-tag et-${e.tier}">${ENEMY_TIER_ZH[e.tier] || e.tier}</span>
            </div>
            <div style="font-size:0.8rem;color:#64748b;margin-top:6px;font-style:italic;">尚未於冒險中遭遇此敵人，交戰後將自動收錄其能力情報。</div>
          </div>`;
      }
      grid.appendChild(item);
    });
    sec.appendChild(grid);
    container.appendChild(sec);
  });
}

function renderPotionEncyclopedia() {
  const seen = getSeenPotionSet();
  const all = Object.values(GAME_DATA.potions);
  const seenCnt = all.filter(p => seen.has(p.id)).length;
  document.getElementById('comp-potion-progress').textContent =
    `共 ${all.length} 種藥水（冒險中已遇見 ${seenCnt} / ${all.length} 種）`;

  const tiers = [
    { key: 'common',   label: '⬜ 普通藥水（商店 50 金幣）', color: '#e2e8f0' },
    { key: 'uncommon', label: '🟦 罕見藥水（商店 75 金幣）', color: '#38bdf8' },
    { key: 'rare',     label: '🟨 稀有藥水（商店 100 金幣）', color: '#facc15' }
  ];

  const container = document.getElementById('comp-potions-list');
  container.innerHTML = '';

  tiers.forEach(t => {
    const list = all.filter(p => p.rarity === t.key);
    const sec = document.createElement('div');
    sec.className = 'relic-tier-sec';
    sec.innerHTML = `<div class="relic-tier-title" style="border-left-color:${t.color};color:${t.color};">${t.label}（${list.length} 種）</div>`;
    const grid = document.createElement('div');
    grid.className = 'relic-enc-grid';

    list.forEach(p => {
      const isSeen = seen.has(p.id);
      const item = document.createElement('div');
      item.className = 'relic-enc-item';
      item.innerHTML = `
        <div class="shop-potion-ico">${getPotionSVG(p)}</div>
        <div>
          <div style="font-weight:800;font-size:0.92rem;color:#fef3c7;">
            ${p.name}<span class="pot-rar-tag pt-${p.rarity}">${POTION_RAR_ZH[p.rarity]}</span>${isSeen ? '<span class="pot-seen-tag">✓ 已遇見</span>' : ''}
          </div>
          <div style="font-size:0.8rem;color:#cbd5e1;margin-top:4px;line-height:1.45;">${p.desc}</div>
        </div>`;
      grid.appendChild(item);
    });
    sec.appendChild(grid);
    container.appendChild(sec);
  });
}

function renderRelicEncyclopedia() {
  const seen = getSeenRelicSet();
  const all = Object.values(GAME_DATA.relics);
  const seenCnt = all.filter(r => seen.has(r.id)).length;
  document.getElementById('comp-relic-progress').textContent =
    `已發現 ${seenCnt} / ${all.length} 件（未遇見 ${all.length - seenCnt} 件）`;

  const tiers = [
    { key: 'starter',  label: '🔥 初始遺物', color: '#94a3b8' },
    { key: 'common',   label: '⬜ 普通遺物', color: '#e2e8f0' },
    { key: 'uncommon', label: '🟦 罕見遺物', color: '#38bdf8' },
    { key: 'rare',     label: '🟨 稀有遺物', color: '#facc15' },
    { key: 'event',    label: '🟪 事件遺物（僅限事件取得）', color: '#c084fc' },
    { key: 'shop',     label: '🟩 商店遺物（僅限商店購得）', color: '#2dd4bf' }
  ];

  const container = document.getElementById('comp-relics-list');
  container.innerHTML = '';

  tiers.forEach(t => {
    const list = all.filter(r => r.rarity === t.key);
    const sec = document.createElement('div');
    sec.className = 'relic-tier-sec';
    sec.innerHTML = `<div class="relic-tier-title" style="border-left-color:${t.color};color:${t.color};">${t.label}（${list.filter(r => seen.has(r.id)).length}/${list.length}）</div>`;
    const grid = document.createElement('div');
    grid.className = 'relic-enc-grid';

    list.forEach(r => {
      const isSeen = seen.has(r.id);
      const item = document.createElement('div');
      item.className = 'relic-enc-item' + (isSeen ? '' : ' unseen');
      if (isSeen) {
        item.innerHTML = `
          <div class="relic-enc-ico">${renderRelicIcon(r)}</div>
          <div>
            <div style="font-weight:800;font-size:0.92rem;color:#fef3c7;">
              ${r.name}<span class="relic-rar-tag rt-${r.rarity}">${RELIC_RAR_ZH[r.rarity]}</span>
            </div>
            <div style="font-size:0.8rem;color:#cbd5e1;margin-top:4px;line-height:1.4;">${r.desc}</div>
          </div>`;
      } else {
        item.innerHTML = `
          <div class="relic-enc-ico" style="color:#64748b;">❓</div>
          <div>
            <div style="font-weight:800;font-size:0.92rem;color:#94a3b8;">
              ？？？<span class="relic-rar-tag rt-${r.rarity}">${RELIC_RAR_ZH[r.rarity]}</span>
            </div>
            <div style="font-size:0.8rem;color:#64748b;margin-top:4px;font-style:italic;">尚未遇見此遺物</div>
          </div>`;
      }
      grid.appendChild(item);
    });
    sec.appendChild(grid);
    container.appendChild(sec);
  });
}

function closeCompendiumModal() {
  hideEventCardHoverPreview();
  document.getElementById('compendium-modal').classList.remove('open');
}

function switchCompTab(heroId) {
  activeCompTab = heroId;
  renderCompendium();
}

function buildUnseenCardElement(c) {
  const colorCls = c.type === 'curse' ? 'c-curse'
    : c.hero === 'DES' ? 'c-des'
    : c.hero === '3DES' ? 'c-3des'
    : c.hero === 'AES' ? 'c-aes' : 'c-neutral';
  const rarCls = 'r-' + (c.rarity || 'common');
  const rarZh = { starter: '初始', common: '白卡', uncommon: '藍卡', rare: '金卡', event: '事件卡', curse: '詛咒' }[c.rarity] || '白卡';
  const div = document.createElement('div');
  div.className = `sts-card sts-card-static ${colorCls} ${rarCls} card-unseen`;
  div.innerHTML = `
    <div class="card-orb">?</div>
    <div class="card-banner">？？？</div>
    <div class="card-art-frame">
      <div style="font-size:2.2rem;font-weight:900;color:#64748b;">?</div>
      <span class="card-type-pill">${rarZh}</span>
    </div>
    <div class="card-body-box"><div class="card-body-text">尚未遇見此卡牌<br>${c.type === 'curse' ? '（在事件或進階模式中發現）' : '（在戰鬥、商店或事件中發現）'}</div></div>
  `;
  return div;
}

function renderCompendium() {
  document.querySelectorAll('#comp-tabs .comp-tab').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-hero') === activeCompTab);
  });

  const seen = getSeenCardSet();
  const rarOrder = { starter: 0, common: 1, uncommon: 2, rare: 3, event: 4, curse: 5 };
  const heroCards = availableCardTemplates()
    .filter(c => c.hero === activeCompTab)
    .sort((a, b) => (rarOrder[a.rarity] ?? 9) - (rarOrder[b.rarity] ?? 9));

  const seenCount = heroCards.filter(c => seen.has(c.id)).length;
  const extraHint = (activeCompTab === 'NEUTRAL') ? ' ｜ 僅於商店或事件獎勵出現' : '';
  document.getElementById('comp-progress').textContent =
    `已發現 ${seenCount} / ${heroCards.length} 張（未遇見 ${heroCards.length - seenCount} 張）${extraHint}`;

  const upgradeToggle = document.getElementById('chk-comp-upgrade');
  upgradeToggle.closest('.modal-footer-bar').classList.toggle('show', activeCompTab !== 'CURSE');
  const showUp = upgradeToggle.checked && activeCompTab !== 'CURSE';
  const wrap = document.getElementById('comp-cards');
  wrap.innerHTML = '';

  heroCards.forEach(base => {
    if (!seen.has(base.id)) {
      wrap.appendChild(buildUnseenCardElement(base));
      return;
    }
    const obj = cloneCard(base.id);
    if (showUp) {
      const box = document.createElement('div');
      box.className = 'upgrade-pair-box';
      box.appendChild(buildCardElement(obj, null, true));
      const arr = document.createElement('div');
      arr.className = 'upgrade-pair-arrow';
      arr.textContent = '➔';
      box.appendChild(arr);
      box.appendChild(buildCardElement(makeUpgradedPreview(obj), null, true));
      wrap.appendChild(box);
    } else {
      wrap.appendChild(buildCardElement(obj, null, true));
    }
  });
}

// ==================== 1. 角色選擇畫面 ====================
function initSelectScreen() {
  const bg = document.getElementById('spire-bg-art');
  bg.innerHTML = `<svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 1200 680">
    <path d="M180 680 L215 80 L245 80 L285 680 Z" fill="#0c090c" opacity="0.85"/>
    <ellipse cx="220" cy="360" rx="220" ry="42" fill="#1e1316" opacity="0.7"/>
    <ellipse cx="880" cy="430" rx="310" ry="58" fill="#1d1417" opacity="0.65"/>
    <ellipse cx="620" cy="110" rx="450" ry="68" fill="#0b0c10" opacity="0.8"/>
  </svg>`;

  const row = document.getElementById('stone-row');
  row.innerHTML = '';
  ['DES', '3DES', 'AES'].forEach(hid => {
    const btn = document.createElement('button');
    btn.className = 'stone-btn';
    btn.id = 'stone-' + hid;
    const sealed = hid === SEALED_HERO;
    btn.classList.toggle('stone-sealed', sealed);
    if (sealed) btn.setAttribute('aria-disabled', 'true');
    btn.innerHTML = `${getStoneEmblemSVG(hid)}<span class="stone-label">${sealed ? '🔒 AES · 封印中' : hid}</span>`;
    btn.onclick = () => selectHeroPreview(hid);
    row.appendChild(btn);
  });
  refreshContinueButton();
  refreshHomeSplash();
}

function clearHeroPreview() {
  previewHeroId = null;
  document.getElementById('scr-select').style.background = '';
  document.getElementById('select-watermark').style.opacity = '1';
  document.getElementById('select-prompt').style.opacity = '1';
  document.getElementById('select-info').classList.remove('show');
  document.getElementById('select-portrait').classList.remove('show');
  document.getElementById('btn-embark').style.display = 'none';
  document.querySelectorAll('.stone-btn').forEach(b => b.classList.remove('selected'));
}

function renderAscensionSelector(hid) {
  const box = document.getElementById('sel-asc-row');
  const max = getHeroMaxAscension(hid);
  selectedAscension = Math.min(max, selectedAscension);
  const canDread = isDreadUnlocked(hid) && max === MAX_ASCENSION_LEVEL;
  const canEnding = canDread && isEndingUnlocked(hid);
  endingEnabled = endingEnabled && canEnding;
  dreadEnabled = (dreadEnabled || endingEnabled) && canDread;
  const label = endingEnabled ? '🌌 結局' : (dreadEnabled ? '👁️ 恐懼模式' : `A${selectedAscension}`);
  const rule = ASCENSION_RULES[selectedAscension];
  const description = endingEnabled
    ? '最高難度：含恐懼模式全部負面增益，擊敗第二幕 CodeName:Lee 後開啟終幕「???」。'
    : dreadEnabled
    ? (canEnding ? '沿用 A5 的強化，並在兩幕追加首領的支配。（按 ▶ 可切換至「結局」模式）' : '沿用 A5 的強化，並在兩幕追加首領的支配。通關此模式後解鎖「結局」。')
    : rule ? `【${rule.name}】${rule.desc}`
    : max === 0 ? '以此角色通關後解鎖 A1。' : '基礎難度。';
  box.classList.toggle('active', selectedAscension > 0);
  box.classList.toggle('dread-active', dreadEnabled && !endingEnabled);
  box.classList.toggle('ending-active', endingEnabled);
  const nextDisabled = endingEnabled || (dreadEnabled && !canEnding) || (!dreadEnabled && selectedAscension === max && !canDread);
  box.innerHTML = `<div class="sel-asc-step beta-asc-step">
    <button class="sel-asc-btn" aria-label="降低進階難度" onclick="stepAscensionLevel(-1)" ${selectedAscension === 0 && !dreadEnabled && !endingEnabled ? 'disabled' : ''}>◀</button>
    <span class="sel-asc-lvl">${label}</span>
    <button class="sel-asc-btn" aria-label="提高進階難度" onclick="stepAscensionLevel(1)" ${nextDisabled ? 'disabled' : ''}>▶</button>
  </div><div class="sel-asc-desc">${description}</div>`;
}

function stepAscensionLevel(delta) {
  if (!previewHeroId) return;
  const max = getHeroMaxAscension(previewHeroId);
  const canDread = max === MAX_ASCENSION_LEVEL && isDreadUnlocked(previewHeroId);
  const canEnding = canDread && isEndingUnlocked(previewHeroId);
  if (endingEnabled && delta < 0) {
    endingEnabled = false;
    dreadEnabled = true;
  } else if (dreadEnabled && delta > 0 && canEnding) {
    endingEnabled = true;
  } else if (dreadEnabled && delta < 0) {
    dreadEnabled = false;
  } else if (delta > 0 && selectedAscension === MAX_ASCENSION_LEVEL && canDread) {
    dreadEnabled = true;
  } else {
    selectedAscension = Math.max(0, Math.min(max, selectedAscension + delta));
  }
  selectHeroPreview(previewHeroId);
}

function selectHeroPreview(hid) {
  if (hid === SEALED_HERO) {
    clearHeroPreview();
    showFsToast(SEALED_HERO_MESSAGE);
    return;
  }
  previewHeroId = hid;
  const h = GAME_DATA.heroes[hid];
  const r = GAME_DATA.relics[h.relicId];
  const roundsTxt = hid === 'AES'
    ? '14 層 (14 Rounds)'
    : (hid === '3DES' ? '16 層 (64 Rounds)' : '16 層 (16 Rounds)');

  document.getElementById('scr-select').style.background = h.bgGrad;
  document.getElementById('select-watermark').style.opacity = '0';
  document.getElementById('select-prompt').style.opacity = '0';

  renderAscensionSelector(hid);
  const effAsc = selectedAscension;
  const startHpPreview = (effAsc >= 3) ? Math.max(1, Math.round(h.maxHp * 0.80)) : h.maxHp;

  document.getElementById('sel-name').textContent = h.name;
  document.getElementById('sel-hp').textContent = (effAsc >= 3)
    ? `${startHpPreview}/${h.maxHp} (80%)`
    : `${h.maxHp}/${h.maxHp}`;
  document.getElementById('sel-gold').textContent = h.gold;
  document.getElementById('sel-rounds').textContent = roundsTxt;
  document.getElementById('sel-desc').innerHTML = `${h.descLine1}<br>${h.descLine2}`;
  document.getElementById('sel-relic-ico').textContent = r.icon;
  document.getElementById('sel-relic-name').textContent = r.name;
  document.getElementById('sel-relic-desc').textContent = r.desc;

  document.getElementById('select-portrait').innerHTML = getHeroPortraitSVG(hid);
  document.getElementById('select-portrait').classList.add('show');
  document.getElementById('select-info').classList.add('show');
  document.getElementById('btn-embark').style.display = 'block';

  document.querySelectorAll('.stone-btn').forEach(b => b.classList.remove('selected'));
  document.getElementById('stone-' + hid).classList.add('selected');
}

// ==================== 2. 啟程 & 初始祝福 ====================
function embarkGame() {
  if (!previewHeroId || previewHeroId === SEALED_HERO) return;
  actionToken++;
  isBusy = false;
  const baseHero = Object.assign({}, GAME_DATA.heroes[previewHeroId]);
  const runEnding = !!(endingEnabled && isEndingUnlocked(previewHeroId) && isDreadUnlocked(previewHeroId));
  const runDread = runEnding || !!(dreadEnabled && isDreadUnlocked(previewHeroId));
  const runAsc = runDread ? MAX_ASCENSION_LEVEL : selectedAscension;
  const startHp = (runAsc >= 3) ? Math.max(1, Math.round(baseHero.maxHp * 0.80)) : baseHero.maxHp;
  const act1Variant = Math.random() < 0.5 ? 'human_city' : 'corridor';
  const bossPool = shuffle(act1Variant === 'human_city' ? ACT1_HUMAN_CITY_BOSSES : ACT1_CORRIDOR_BOSSES);
  const chosenBossId = bossPool[0];
  const chosenBoss2Id = bossPool[1];
  G = {
    hero: baseHero,
    hp: startHp,
    maxHp: baseHero.maxHp,
    gold: baseHero.gold,
    floor: 0,
    act: 1,
    act1Variant,
    act1BossId: chosenBossId,
    act1Boss2Id: chosenBoss2Id,
    deck: baseHero.starterDeck.map(id => cloneCard(id)),
    relics: [baseHero.relicId],
    potions: Array(runAsc >= 2 ? 2 : 3).fill(null),
    potionChance: 40,
    cardRareOffset: -5,
    unknownOdds: { ...UNKNOWN_ROOM_WEIGHTS },
    lastRoomType: null,
    shopRemoveCount: 0,
    ascension: runAsc,
    dreadMode: runDread,
    endingMode: runEnding,
    act3BossPair: null,
    incenseCount: 0,
    lamentCharges: 0,
    map: buildGraphMap(baseHero.mapFloors, runAsc),
    currentNodeId: null,
    usedEvents: [],
    battlesWon: 0,
    elitesDefeated: 0,
    bossesDefeated: 0,
    normalFightCount: 0,
    lastEasyKey: null,
    lastHardKey: null,
    lastEliteId: null,
    savedElapsedSec: 0,
    startTime: Date.now(),
    combat: null,
    lootState: null,
    floorSnapshot: null
  };
  document.getElementById('sts-topbar').classList.add('show');
  document.getElementById('sts-relic-bar').classList.add('show');
  markCardsSeen(G.deck.map(c => c.id));
  markRelicsSeen(G.relics);
  G.neowOptions = rollNeowOptions();
  if (timerHandle) clearInterval(timerHandle);
  timerHandle = setInterval(updateTimer, 1000);
  updateTopBar();
  saveFloorSnapshot('neow', { options: G.neowOptions });
  openNeowIntro();
}

function updateTimer() {
  if (!G || document.hidden) return;
  const sec = Math.floor((Date.now() - G.startTime) / 1000) + (G.savedElapsedSec || 0);
  document.getElementById('tb-timer').textContent =
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

function updateTopBar() {
  if (!G) return;
  const icons = { DES: '⚔️', '3DES': '🛡️', AES: '💠' };
  document.getElementById('tb-hero-ico').textContent = icons[G.hero.id] || '⚔️';
  document.getElementById('tb-hero-name').textContent = G.hero.name;
  document.getElementById('tb-potions').classList.toggle('expanded-belt', getMaxPotionSlots() > 3);
  const ascBadge = document.getElementById('tb-asc-badge');
  if (ascBadge) {
    ascBadge.classList.toggle('tb-dread-badge', G.dreadMode && !G.endingMode);
    ascBadge.classList.toggle('tb-ending-badge', !!G.endingMode);
    ascBadge.textContent = G.endingMode ? '🌌 結局' : (G.dreadMode ? `👁️ A${G.ascension}` : `A${G.ascension}`);
  }
  document.getElementById('tb-hp').textContent = `${G.hp}/${G.maxHp}`;
  document.getElementById('tb-gold').textContent = G.gold;
  const rText = (G.act === 3)
    ? `終幕 第 ${G.floor}/${G.map.totalFloors} 層`
    : (G.act === 2)
    ? `終焉 第 ${G.floor}/${G.map.totalFloors} 層`
    : (G.hero.roundsPerFloor > 1
      ? `第 ${G.floor}/${G.hero.mapFloors} 層 (R${G.floor * G.hero.roundsPerFloor}/${G.hero.totalRounds})`
      : `第 ${G.floor}/${G.hero.mapFloors} 層`);
  document.getElementById('tb-floor').textContent = G.tutorial ? '戰鬥練習' : rText;
  document.getElementById('tb-deck-cnt').textContent = G.deck.length;
  renderPotionBelt();

  const rBar = document.getElementById('sts-relic-bar');
  const getRelicCounterVal = rid => {
    if (rid === 'rel_lament') return String(G.lamentCharges);
    if (rid === 'rel_incense') return String(G.incenseCount || 0);
    if (rid === 'rel_rsa' && G.combat) return String(G.combat.atkCounter % 4);
    if (rid === 'rel_pen_nib' && G.combat) return String(G.combat.atkCounter % 8);
    if ((rid === 'rel_shuriken' || rid === 'rel_ornamental_fan') && G.combat) return String(G.combat.turnAtkCount || 0);
    if (rid === 'rel_kunai' && G.combat) return String(G.combat.turnSkillCount || 0);
    if (rid === 'rel_pocketwatch' && G.combat) return G.combat.playedThisTurn <= 3 ? String(G.combat.playedThisTurn) : '✕';
    return '';
  };
  const relicSig = G.relics.map(rid => rid + ':' + getRelicCounterVal(rid)).join('|');
  if (rBar.dataset.sig !== relicSig) {
    rBar.dataset.sig = relicSig;
    rBar.innerHTML = '';
    const frag = document.createDocumentFragment();
    G.relics.forEach(rid => {
      const r = GAME_DATA.relics[rid];
      if (!r) return;
      const div = document.createElement('div');
      div.className = 'relic-icon';
      const cv = getRelicCounterVal(rid);
      const counter = cv !== '' ? `<span class="relic-counter">${cv}</span>` : '';
      div.innerHTML = `${renderRelicIcon(r)}${counter}<div class="relic-tooltip"><strong style="color:#fde047;">${r.name}</strong> <span class="relic-rar-tag rt-${r.rarity}">${RELIC_RAR_ZH[r.rarity]}</span><br>${r.desc}</div>`;
      frag.appendChild(div);
    });
    rBar.appendChild(frag);
    if (currentScreenId === 'scr-shop' && typeof fitShopCarpet === 'function') {
      requestAnimationFrame(fitShopCarpet);
    }
  }
}

// 隨機產生 4 個風格互異的初始祝福選項（共 14 種選項池！）
function rollNeowOptions() {
  const slot1 = [
    { id: 'remove',   html: '[ <span class="txt-good">從牌組中移除 1 張牌</span> ]' },
    { id: 'up_pick',  html: '[ <span class="txt-good">選擇 1 張初始卡牌進行升級</span> ]' },
    { id: 'gold_100', html: '[ <span class="txt-good">獲得 100 金幣</span> ]' },
    { id: 'maxhp_8',  html: '[ <span class="txt-good">最大生命 +8</span> ]' }
  ];
  const slot2 = [
    { id: 'lament',     html: '[ <span class="txt-good">接下來 3 場戰鬥中的敵人將只有 1 點生命</span> ]' },
    { id: 'com_relic',  html: '[ <span class="txt-good">獲得 1 件隨機普通遺物</span> ]' },
    { id: 'pick_blue',  html: '[ <span class="txt-good">選擇 1 張藍卡加入牌組</span> ]' },
    { id: 'rand_cards', html: '[ <span class="txt-good">獲得 2 張隨機職業卡牌</span> ]' }
  ];
  const slot3 = [
    { id: 'gold_rare_relic', html: '[ <span class="txt-bad">失去所有金幣</span>，<span class="txt-good">獲得 1 件隨機稀有遺物</span> ]' },
    { id: 'hp_pick_gold',    html: '[ <span class="txt-bad">失去 10 點生命</span>，<span class="txt-good">選擇 1 張金卡加入牌組</span> ]' },
    { id: 'maxhp_gold_200',  html: '[ <span class="txt-bad">最大生命 -6</span>，<span class="txt-good">獲得 200 金幣</span> ]' },
    { id: 'hp_unc_relic',    html: '[ <span class="txt-bad">失去 8 點生命</span>，<span class="txt-good">獲得 1 件隨機罕見遺物</span> ]' }
  ];
  const slot4 = [
    { id: 'swap_starter', html: '[ <span class="txt-bad">失去你的初始遺物</span>，<span class="txt-good">獲得 1 件隨機稀有遺物</span> ]' },
    { id: 'hp_up1',       html: '[ <span class="txt-good">最大生命 +10，並隨機升級 1 張牌</span> ]' }
  ];
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  return [pick(slot1), pick(slot2), pick(slot3), pick(slot4)];
}

function openNeowIntro() {
  document.getElementById('neow-hero').innerHTML = getHeroSpriteSVG(G.hero.id);
  document.getElementById('neow-whale').innerHTML = getWhaleSVG();
  document.getElementById('neow-speech').textContent = '你好……';
  document.getElementById('neow-choices').innerHTML =
    `<button class="sts-choice-bar" onclick="openNeowOptions()">[ 對話 ]</button>`;
  showScreen('scr-neow');
}

function openNeowOptions() {
  document.getElementById('neow-speech').textContent = '選擇……';
  const opts = G.neowOptions || rollNeowOptions();
  const wrap = document.getElementById('neow-choices');
  wrap.innerHTML = '';
  opts.forEach(o => {
    const b = document.createElement('button');
    b.className = 'sts-choice-bar';
    b.innerHTML = o.html;
    b.onclick = () => pickNeow(o.id);
    wrap.appendChild(b);
  });
}

function finishNeow(msg) {
  const extra = rollRelicByRarity({ common: 70, uncommon: 30, rare: 0 });
  const potion = rollPotionByRarity({ common: 70, uncommon: 30, rare: 0 });
  if (extra) grantRelic(extra.id);
  if (potion) addPotionToBelt(potion.id);
  saveFloorSnapshot('neow_done', { message: (msg || '去吧……') + ' 額外獲得' + (extra ? extra.name : '') + '、' + (potion ? potion.name : '') + '。' });
  renderNeowFarewell(G.floorSnapshot.roomData.message);
}

function renderNeowFarewell(message) {
  document.getElementById('neow-speech').textContent = message;
  document.getElementById('neow-choices').innerHTML =
    `<button class="sts-choice-bar" onclick="openMainMap(true)">[ 離開 ]</button>`;
  updateTopBar();
}

function pickNeow(act) {
  if (act === 'remove') {
    openRemoveCardModal(() => finishNeow('精簡了牌組……去吧……'), true);
    return;
  }
  if (act === 'up_pick') {
    const list = G.deck.filter(c => !c.upgraded && c.type !== 'status' && c.type !== 'curse');
    openCustomCardModal('⚒️ 選擇 1 張初始牌進行升級', list, async c => {
      const beforeSnap = Object.assign({}, c);
      upgradeCardObj(c); closeCardModal();
      await playCardUpgradeAnim([{ before: beforeSnap, after: c }], '⚒️ 祝福鍛造強化！');
      finishNeow(`【${c.name}】已獲得強化……`);
    }, true, false);
    return;
  }
  if (act === 'pick_blue' || act === 'hp_pick_gold') {
    const rar = (act === 'pick_blue') ? 'uncommon' : 'rare';
    if (act === 'hp_pick_gold') G.hp = Math.max(1, G.hp - 10);
    const pool = shuffle(availableCardTemplates().filter(c => c.hero === G.hero.id && c.rarity === rar)).slice(0, 3);
    markCardsSeen(pool.map(c => c.id));
    const objs = pool.map(c => cloneCard(c.id));
    openCustomCardModal(rar === 'rare' ? '🟨 選擇 1 張金卡加入牌組' : '🟦 選擇 1 張藍卡加入牌組', objs, picked => {
      addCardToDeck(picked); closeCardModal();
      spawnCardToDeckFly(picked);
      finishNeow(`獲得了【${picked.name}】……`);
    }, true, true);
    return;
  }
  if (act === 'gold_100') {
    G.gold += 100; finishNeow('帶著財富啟程吧……');
  } else if (act === 'maxhp_8') {
    G.maxHp += 8; G.hp += 8; finishNeow('體魄變得更加堅韌……');
  } else if (act === 'lament') {
    grantRelic('rel_lament'); G.lamentCharges = 3;
    finishNeow('願祝福伴你前行……');
  } else if (act === 'com_relic') {
    const got = rollRelicExact('common') || rollRelicByRarity({ common: 100, uncommon: 0, rare: 0 });
    if (got) { grantRelic(got.id); finishNeow(`獲得了【${got.name}】……`); }
    else finishNeow('去吧……');
  } else if (act === 'rand_cards') {
    const ids = rollWeightedCards(G.hero.id, 2, { common: 60, uncommon: 35, rare: 5 }, false);
    markCardsSeen(ids);
    const added = ids.map(id => cloneCard(id));
    added.forEach(c => addCardToDeck(c));
    spawnCardToDeckFly(added);
    finishNeow(`獲得了 2 張新卡牌……`);
  } else if (act === 'gold_rare_relic') {
    G.gold = 0;
    const got = rollRelicExact('rare') || rollRelicByRarity({ common: 0, uncommon: 30, rare: 70 });
    if (got) { grantRelic(got.id); finishNeow(`獲得了稀有遺物【${got.name}】……`); }
    else finishNeow('去吧……');
  } else if (act === 'maxhp_gold_200') {
    G.maxHp = Math.max(20, G.maxHp - 6); G.hp = Math.min(G.hp, G.maxHp); G.gold += 200;
    finishNeow('沉重的代價換來了豐厚金幣……');
  } else if (act === 'hp_unc_relic') {
    G.hp = Math.max(1, G.hp - 8);
    const got = rollRelicExact('uncommon') || rollRelicByRarity({ common: 0, uncommon: 80, rare: 20 });
    if (got) { grantRelic(got.id); finishNeow(`獲得了罕見遺物【${got.name}】……`); }
    else finishNeow('去吧……');
  } else if (act === 'swap_starter') {
    G.relics = G.relics.filter(id => GAME_DATA.relics[id].rarity !== 'starter');
    const got = rollRelicExact('rare') || rollRelicByRarity({ common: 0, uncommon: 20, rare: 80 });
    if (got) { grantRelic(got.id); finishNeow(`以初始遺物換得了【${got.name}】……`); }
    else finishNeow('去吧……');
  } else if (act === 'hp_up1') {
    G.maxHp += 10; G.hp += 10;
    const up = shuffle(G.deck.filter(c => !c.upgraded && c.type !== 'status' && c.type !== 'curse'))[0];
    if (up) {
      const beforeSnap = Object.assign({}, up);
      upgradeCardObj(up);
      playCardUpgradeAnim([{ before: beforeSnap, after: up }], '⚒️ 隨機鍛造強化！');
    }
    finishNeow('力量已強化……去吧……');
  }
}

// ==================== 3. 羊皮紙分岔路線地圖 ====================
function buildGraphMap(totalFloors, ascension = 0, rng = Math.random) {
  const columns = 7;
  const cols = Array.from({ length: columns }, (_, i) => i);
  const grid = {};
  const edges = [];
  const rows = Array.from({ length: totalFloors + 1 }, () => []);
  const parents = new Map();

  function getOrCreate(f, c) {
    const id = `${f}-${c}`;
    if (!grid[id]) {
      grid[id] = { id, floor: f, col: c, type: '', visited: false, next: [],
        jx: (rng() - 0.5) * 2.2, jy: (rng() - 0.5) * 9 };
      rows[f].push(grid[id]);
      parents.set(id, []);
    }
    return grid[id];
  }

  function connect(from, to) {
    if (from.next.includes(to.id)) return;
    from.next.push(to.id);
    parents.get(to.id).push(from);
    edges.push({ from: from.id, to: to.id });
  }

  function nextColumns(f, fromCol) {
    return cols.filter(toCol => {
      if (Math.abs(toCol - fromCol) > 1) return false;
      const destId = `${f + 1}-${toCol}`;
      if (f === 1 && parents.get(destId)?.some(parent => parent.col !== fromCol)) return false;
      return rows[f].every(node => node.next.every(id =>
        (fromCol - node.col) * (toCol - grid[id].col) >= 0
      ));
    });
  }

  const choose = options => options[Math.floor(rng() * options.length)];
  const lastRoom = totalFloors - 1;
  const boss = getOrCreate(totalFloors, (columns - 1) / 2);
  boss.type = 'boss';
  boss.jx = boss.jy = 0;
  for (let path = 0; path < 6; path++) {
    const starts = cols.filter(col =>
      (path !== 1 || col !== rows[1][0].col) && nextColumns(1, col).length > 0
    );
    let node = getOrCreate(1, choose(starts));
    for (let floor = 1; floor < lastRoom; floor++) {
      const next = getOrCreate(floor + 1, choose(nextColumns(floor, node.col)));
      connect(node, next);
      node = next;
    }
    connect(node, boss);
  }

  // 用角色的加密輪數決定樓層長度，寶箱放在約六成的位置。
  const treasureFloor = Math.round(lastRoom * 9 / 15);
  rows[1].forEach(node => { node.type = 'enemy'; });
  rows[treasureFloor].forEach(node => { node.type = 'treasure'; });
  rows[lastRoom].forEach(node => { node.type = 'rest'; });
  const rooms = rows.flatMap(row => row.sort((a, b) => a.col - b.col)).filter(node => !node.type);
  const roomCount = Object.keys(grid).length - 1;
  const weights = { shop: 0.05, rest: 0.12, event: 0.22, elite: ascension >= 1 ? 0.128 : 0.08 };
  const specialRooms = Object.entries(weights).flatMap(([type, weight]) =>
    Array(Math.round(roomCount * weight)).fill(type)
  );
  const bucket = shuffle(specialRooms.concat(Array(Math.max(0, rooms.length - specialRooms.length)).fill('enemy')), rng);

  for (const node of rooms) {
    const inbound = parents.get(node.id);
    const siblingTypes = new Set(inbound.flatMap(parent => parent.next.map(id => grid[id].type)));
    const canAssign = type => {
      if (siblingTypes.has(type)) return false;
      if ((type === 'elite' || type === 'rest') && node.floor < 6) return false;
      if (type === 'rest' && node.floor === lastRoom - 1) return false;
      return !['elite', 'rest', 'shop'].includes(type) || inbound.every(parent => parent.type !== type);
    };
    const index = bucket.findIndex(canAssign);
    if (index >= 0) {
      [node.type] = bucket.splice(index, 1);
    } else {
      // 配額無法滿足分岔時，優先找其他合法房型，再回退到普通戰。
      node.type = ['enemy', 'event', 'shop', 'rest', 'elite'].find(canAssign) || 'enemy';
    }
  }
  return { totalFloors, columns, nodes: grid, edges };
}

function getReachableIds() {
  if (!G.currentNodeId) {
    return Object.values(G.map.nodes).filter(n => n.floor === 1).map(n => n.id);
  }
  return G.map.nodes[G.currentNodeId].next || [];
}

const MAP_NODE_META = [
  { type: 'enemy',    name: '普通敵人' },
  { type: 'elite',    name: '精英強敵' },
  { type: 'event',    name: '未知房間' },
  { type: 'shop',     name: '神秘商人' },
  { type: 'rest',     name: '休息營火' },
  { type: 'treasure', name: '財寶室' },
  { type: 'boss',     name: '最終首領' }
];

function getMapNodeSVG(type) {
  if (type === 'enemy') {
    return `<span class="map-emoji-ico" aria-hidden="true">💀</span>`;
  }
  if (type === 'elite') {
    return `<span class="map-emoji-ico map-emoji-elite" aria-hidden="true">😈</span>`;
  }
  if (type === 'event') {
    return `<svg viewBox="0 0 36 36" aria-hidden="true">
      <path d="M12.5 13 C12.5 9.2 15.2 7 18.5 7 C22.2 7 24.6 9.3 24.6 12.4 C24.6 15.6 21.8 16.8 19.8 18.4 C18.6 19.3 18.2 20.4 18.2 22.2"
            fill="none" stroke="#f5d0fe" stroke-width="3.8" stroke-linecap="round"/>
      <circle cx="18.2" cy="27.8" r="2.5" fill="#fde047"/>
    </svg>`;
  }
  if (type === 'shop') {
    return `<svg viewBox="0 0 36 36" aria-hidden="true">
      <path d="M13 8 L15.5 11.5 H20.5 L23 8 L20.5 6.5 L18 8 L15.5 6.5 Z" fill="#f59e0b" stroke="#fef3c7" stroke-width="1.2"/>
      <path d="M14.5 11.5 H21.5 L26.5 20.5 C27.5 25.2 24.2 29.5 18 29.5 C11.8 29.5 8.5 25.2 9.5 20.5 Z"
            fill="#eab308" stroke="#fef9c3" stroke-width="1.6"/>
      <path d="M18 15 V26 M20.8 17.5 C20.8 16.2 19.6 15.5 18 15.5 C16.3 15.5 15.2 16.4 15.2 17.6 C15.2 19.2 20.8 19.6 20.8 21.8 C20.8 23.2 19.6 24.2 18 24.2 C16.3 24.2 15.1 23.3 15 22"
            fill="none" stroke="#713f12" stroke-width="2.1" stroke-linecap="round"/>
    </svg>`;
  }
  if (type === 'rest') {
    return `<svg viewBox="0 0 36 36" aria-hidden="true">
      <path d="M18 6 C21 11 25.5 14 25.5 19.5 C25.5 23.8 22.2 26.8 18 26.8 C13.8 26.8 10.5 23.8 10.5 19.5 C10.5 15.5 13 13 14.5 11 C14.5 13.5 15.8 14.8 16.6 15.2 C16.2 11.5 16.8 8.5 18 6 Z"
            fill="#f97316" stroke="#fed7aa" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M18 13.5 C20.2 16.5 22 18.2 22 21 C22 23.5 20.2 25.2 18 25.2 C15.8 25.2 14 23.5 14 21 C14 18.8 15.8 16.8 18 13.5 Z"
            fill="#fef08a"/>
      <path d="M8 29.5 L28 25.5 M8 25.5 L28 29.5" stroke="#a16207" stroke-width="3.2" stroke-linecap="round"/>
    </svg>`;
  }
  if (type === 'treasure') {
    return `<svg viewBox="0 0 36 36" aria-hidden="true">
      <path d="M7 15 C7 10.8 10.5 9 18 9 C25.5 9 29 10.8 29 15 Z" fill="#d97706" stroke="#fef08a" stroke-width="1.6"/>
      <rect x="7" y="15" width="22" height="13.5" rx="2.5" fill="#b45309" stroke="#fef08a" stroke-width="1.6"/>
      <path d="M7 18 H29" stroke="#fef08a" stroke-width="2"/>
      <rect x="15.2" y="16" width="5.6" height="6.2" rx="1.2" fill="#fde047" stroke="#78350f" stroke-width="1.3"/>
      <circle cx="18" cy="19.1" r="1.1" fill="#78350f"/>
    </svg>`;
  }
  // boss
  return `<svg viewBox="0 0 44 44" aria-hidden="true">
    <path d="M11 13 L14 6 L19 11 L22 4 L25 11 L30 6 L33 13 Z" fill="#facc15" stroke="#fef9c3" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M9 19 C6 15 6 10 10 11 C10 14 11.5 15 13 16" fill="#fb7185" stroke="#ffe4e6" stroke-width="1.2"/>
    <path d="M35 19 C38 15 38 10 34 11 C34 14 32.5 15 31 16" fill="#fb7185" stroke="#ffe4e6" stroke-width="1.2"/>
    <path d="M11 22 C11 15 15.5 13 22 13 C28.5 13 33 15 33 22 C33 27 30.5 30 29 33 V38 H15 V33 C13.5 30 11 27 11 22 Z"
          fill="#ffe4e6" stroke="#881337" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="14,22 20,24 15.5,27" fill="#881337"/>
    <polygon points="30,22 24,24 28.5,27" fill="#881337"/>
    <circle cx="17" cy="24.5" r="1.6" fill="#fde047"/>
    <circle cx="27" cy="24.5" r="1.6" fill="#fde047"/>
    <path d="M18.5 32.5 V38 M22 32.5 V38 M25.5 32.5 V38" stroke="#881337" stroke-width="1.8"/>
  </svg>`;
}

function renderMapLegends() {
  document.querySelectorAll('[data-map-legend="1"] .legend-list').forEach(list => {
    list.innerHTML = MAP_NODE_META.map(m => `
      <div class="legend-row">
        <span class="legend-medallion mn-${m.type}">${getMapNodeSVG(m.type)}</span>
        <span>${m.name}</span>
      </div>`).join('');
  });
}

function buildHiddenTrialMap() {
  const nodes = {
    '1-2': { id: '1-2', floor: 1, col: 2, type: 'shop', visited: false, next: ['2-2'], jx: 0, jy: 0 },
    '2-2': { id: '2-2', floor: 2, col: 2, type: 'rest', visited: false, next: ['3-2'], jx: 0, jy: 0 },
    '3-2': { id: '3-2', floor: 3, col: 2, type: 'elite', visited: false, next: ['4-2'], jx: 0, jy: 0 },
    '4-2': { id: '4-2', floor: 4, col: 2, type: 'final_boss', visited: false, next: [], jx: 0, jy: 0 }
  };
  const edges = [
    { from: '1-2', to: '2-2' },
    { from: '2-2', to: '3-2' },
    { from: '3-2', to: '4-2' }
  ];
  return { totalFloors: 4, nodes, edges, isHiddenAct: true };
}

function buildFinalEndingMap() {
  const nodes = {
    '1-2': { id: '1-2', floor: 1, col: 2, type: 'shop', visited: false, next: ['2-2'], jx: 0, jy: 0 },
    '2-2': { id: '2-2', floor: 2, col: 2, type: 'rest', visited: false, next: ['3-2'], jx: 0, jy: 0 },
    '3-2': { id: '3-2', floor: 3, col: 2, type: 'primordial_boss', visited: false, next: [], jx: 0, jy: 0 }
  };
  const edges = [
    { from: '1-2', to: '2-2' },
    { from: '2-2', to: '3-2' }
  ];
  return { totalFloors: 3, nodes, edges, isHiddenAct: true, isFinalAct: true };
}

function shouldExtendTrialMap(snap) {
  return snap.act === 2 && snap.map?.isHiddenAct && snap.map.totalFloors === 3 && snap.floor < 3;
}

function restoreRunMap(snap) {
  if (!shouldExtendTrialMap(snap)) return deepClone(snap.map);
  const map = buildHiddenTrialMap();
  for (const id of ['1-2', '2-2']) map.nodes[id].visited = !!snap.map.nodes[id]?.visited;
  return map;
}

function getBossMapIconSVG(bossId) {
  const tmpl = getEnemyTmpl(bossId);
  if (tmpl) return getEnemySpriteSVG(tmpl.art);
  return getMapNodeSVG('boss');
}

function enterHiddenTrialAct() {
  if (!G || G.act === 2) return;
  G._shopData = null;
  G.act = 2;
  G.floor = 0;
  G.currentNodeId = null;
  G.combat = null;
  G.map = buildHiddenTrialMap();
  const healAmt = Math.round(G.maxHp * 0.80);
  G.hp = Math.min(G.maxHp, G.hp + healAmt);
  updateTopBar();
  saveFloorSnapshot('act2_intro');
  return showSecondActIntro();
}

async function showSecondActIntro() {
  const token = ++actionToken;
  isBusy = true;
  showScreen('scr-act-transition');
  await playActIntro(2, token);
  if (token !== actionToken) return;
  isBusy = false;
  saveFloorSnapshot('wang');
  openWangIntro();
  showFsToast('🔥 終焉入口已開啟，回復 80% 最大生命。');
}

function enterFinalEndingAct() {
  if (!G || G.act === 3) return;
  G._shopData = null;
  G._returnBattleLoot = null;
  G.act = 3;
  G.floor = 0;
  G.currentNodeId = null;
  G.combat = null;
  G.act3BossPair = null;
  G.map = buildFinalEndingMap();
  const healAmt = Math.round(G.maxHp * 0.80);
  G.hp = Math.min(G.maxHp, G.hp + healAmt);
  updateTopBar();
  saveFloorSnapshot('act3_lee_farewell');
  showFsToast('🌌 進入終幕「???」，回復 80% 最大生命！');
  return playAct3LeeFarewell();
}

async function showFinalActIntro() {
  const token = ++actionToken;
  isBusy = true;
  showScreen('scr-act-transition');
  await playActIntro(3, token);
  if (token !== actionToken) return;
  isBusy = false;
  openMainMap(true);
}

async function playAct3LeeFarewell() {
  const token = ++actionToken;
  isBusy = true;
  const scene = document.getElementById('tower-scene');
  const heroEl = document.getElementById('tower-hero');
  const leeEl = document.getElementById('tower-lee');
  const dlg = document.getElementById('tower-dialog');
  const dlgTxt = document.getElementById('tower-dialog-text');
  const titleEl = document.getElementById('tower-scene-title');
  scene.classList.remove('knockdown', 'dissolving', 'lee-farewell-mode');
  scene.querySelectorAll('.tower-dissolve-mote, .lee-farewell-canvas, .lee-farewell-relic-pop').forEach(m => m.remove());
  scene.classList.add('lee-farewell-mode');
  dlg.classList.remove('show');
  dlgTxt.textContent = '';
  if (titleEl) titleEl.textContent = '終焉「CodeName:Lee」';
  heroEl.innerHTML = getHeroSpriteSVG(G.hero.id);
  leeEl.innerHTML = `
    <div class="lee-farewell-wrap">
      <div class="lee-farewell-halo"></div>
      <img class="lee-farewell-img" alt="終焉 CodeName:Lee">
      <div class="lee-farewell-scan"></div>
    </div>`;
  const leeImg = leeEl.querySelector('.lee-farewell-img');
  const leeHalo = leeEl.querySelector('.lee-farewell-halo');
  const leeScan = leeEl.querySelector('.lee-farewell-scan');
  setLeeAwakenedPortrait(leeImg);

  const fxCanvas = document.createElement('canvas');
  fxCanvas.className = 'lee-farewell-canvas';
  scene.appendChild(fxCanvas);

  const relicPop = document.createElement('div');
  relicPop.className = 'lee-farewell-relic-pop';
  relicPop.innerHTML = `${renderRelicIcon(GAME_DATA.relics.rel_codename_lee)} <span>獲得紀念遺物：【終焉「CodeName:Lee」】</span>`;
  scene.appendChild(relicPop);

  let rafId = 0;
  const cleanup = () => {
    cancelAnimationFrame(rafId);
    scene.classList.remove('lee-farewell-mode', 'dissolving');
    fxCanvas.remove();
    relicPop.remove();
  };
  const grantCommemorative = () => {
    if (G && !G.relics.includes('rel_codename_lee')) {
      grantRelic('rel_codename_lee');
      updateTopBar();
    }
  };
  const finish = () => {
    towerEpilogueDoneFn = null;
    grantCommemorative();
    cleanup();
    isBusy = false;
    saveFloorSnapshot('act3_intro');
    showFinalActIntro();
  };
  towerEpilogueDoneFn = finish;
  showScreen('scr-tower-epilogue');
  void scene.offsetWidth;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  await sleep(reduced ? 250 : 500);
  if (token !== actionToken) { cleanup(); return; }

  dlgTxt.textContent = '「我想，都走到這一步了，是時候面對真正的挑戰了。」';
  dlg.classList.add('show');
  await sleep(reduced ? 500 : 1000);
  if (token !== actionToken) { cleanup(); return; }

  grantCommemorative();
  relicPop.classList.add('show');
  await sleep(reduced ? 900 : 2100);
  if (token !== actionToken) { cleanup(); return; }

  // 覺醒 CodeName:Lee 專屬光幕掃描＋密文粒子消逝動畫（動態同步畫布與視窗尺寸，全解析度不偏移）
  if (reduced) {
    leeImg.style.opacity = '0';
    leeHalo.style.opacity = '0';
    await sleep(600);
  } else {
    try { if (leeImg.decode) await leeImg.decode(); } catch (e) {}
    if (token !== actionToken) { cleanup(); return; }
    const lctx = fxCanvas.getContext('2d');
    const HEX = '0123456789ABCDEF';
    const particles = [];
    const durMs = 2800;
    const tStart = performance.now();
    let lastCssW = 0, lastCssH = 0, lastDpr = 0;

    const syncCanvasMetrics = () => {
      const sr = scene.getBoundingClientRect();
      const cssW = Math.max(1, sr.width);
      const cssH = Math.max(1, sr.height);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (Math.abs(cssW - lastCssW) > 0.5 || Math.abs(cssH - lastCssH) > 0.5 || dpr !== lastDpr) {
        if (lastCssW > 0 && lastCssH > 0) {
          const sx = cssW / lastCssW, sy = cssH / lastCssH;
          for (const pt of particles) { pt.x *= sx; pt.y *= sy; }
        }
        fxCanvas.width = Math.max(1, Math.round(cssW * dpr));
        fxCanvas.height = Math.max(1, Math.round(cssH * dpr));
        lastCssW = cssW; lastCssH = cssH; lastDpr = dpr;
      }
      lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { sr, cssW, cssH };
    };

    await new Promise(resolve => {
      let cachedSr = null, cachedLr = null;
      const updateBounds = () => {
        const m = syncCanvasMetrics();
        cachedSr = m.sr;
        const rawLr = leeImg.getBoundingClientRect();
        cachedLr = (rawLr.width > 4 && rawLr.height > 4) ? rawLr : leeEl.getBoundingClientRect();
      };
      updateBounds();
      const onWinResize = () => updateBounds();
      window.addEventListener('resize', onWinResize);
      let lastT = performance.now();
      const glyphs = buildWangAuraGlyphs();

      function tick(now) {
        if (token !== actionToken) { window.removeEventListener('resize', onWinResize); resolve(); return; }
        const dt = Math.min(0.05, Math.max(0.001, (now - lastT) * 0.001));
        lastT = now;
        const fScale = dt * 60;
        const elapsed = now - tStart;
        const p = Math.min(1, elapsed / durMs);
        lctx.clearRect(0, 0, lastCssW, lastCssH);

        const sr = cachedSr, lr = cachedLr;
        const cx = lr.left - sr.left + lr.width / 2;
        const topY = lr.top - sr.top;
        const botY = topY + lr.height;

        const maskPct = -18 + p * 124;
        leeImg.style.setProperty('--lee-dissolve', maskPct.toFixed(1) + '%');
        leeScan.style.setProperty('--lee-scan-y', Math.min(102, p * 105).toFixed(1) + '%');
        leeScan.style.opacity = p < 0.96 ? '1' : '0';
        leeHalo.style.opacity = String(Math.max(0, 1 - p * 1.15));
        leeHalo.style.transform = `scale3d(${(1 + p * 0.36).toFixed(2)},${(1 + p * 0.36).toFixed(2)},1)`;

        if (p < 0.95 && lr.width > 0 && lr.height > 0 && particles.length < 180) {
          const curY = botY - p * (botY - topY);
          const halfW = lr.width * (p < 0.65 ? 0.44 : 0.26);
          const scale = Math.max(0.65, Math.min(1.15, lr.height / 240));
          const spawnN = Math.max(2, Math.round(5 * fScale));
          for (let k = 0; k < spawnN; k++) {
            const ci = Math.random() < 0.55 ? 2 : (Math.random() < 0.8 ? 1 : 0);
            particles.push({
              x: cx + (Math.random() - 0.5) * halfW * 2,
              y: curY + (Math.random() - 0.5) * 14 * scale,
              vx: (Math.random() - 0.5) * 72 * scale,
              vy: -(48 + Math.random() * 126) * scale,
              life: 1,
              decay: 0.66 + Math.random() * 0.84,
              sz: (2 + Math.random() * 4.5) * scale,
              gSpr: Math.random() < 0.36 ? glyphs[ci][(Math.random() * glyphs[ci].length) | 0] : null,
              col: ci === 2 ? '#fde047' : (ci === 1 ? '#f472b6' : '#67e8f9')
            });
          }
        }
        for (let i = particles.length - 1; i >= 0; i--) {
          const pt = particles[i];
          pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= pt.decay * dt;
          if (pt.life <= 0) { particles[i] = particles[particles.length - 1]; particles.pop(); continue; }
          lctx.globalAlpha = pt.life;
          if (pt.gSpr) lctx.drawImage(pt.gSpr, pt.x, pt.y);
          else { lctx.fillStyle = pt.col; lctx.fillRect(pt.x, pt.y, pt.sz, pt.sz); }
        }
        lctx.globalAlpha = 1;

        if (elapsed < durMs + 750 || particles.length > 0) {
          rafId = requestAnimationFrame(tick);
        } else {
          window.removeEventListener('resize', onWinResize);
          resolve();
        }
      }
      rafId = requestAnimationFrame(tick);
    });
  }
  if (token !== actionToken) { cleanup(); return; }
  finish();
}

function openWangIntro() {
  const dread = G.dreadMode;
  document.getElementById('neow-hero').innerHTML = getHeroSpriteSVG(G.hero.id);
  document.getElementById('neow-whale').innerHTML = dread ? ''
    : '<figure class="wang-portrait"><img src="assets/wang_tiaowu.png" alt=""><figcaption>王條悟</figcaption></figure>';
  document.getElementById('neow-speech').textContent = dread
    ? '這裡已經沒有人類了，代替我，了結這個世界。' : '帶上其中一個東西吧，我想你用得上';
  const choices = [
    ['shop', '獲得 666 金幣並立刻逛一次商店。離開後仍可造訪地圖上的商人。往後每場戰鬥開始時，在抽牌堆加入 2 張 WEP 雜訊。'],
    ['draw', '獲得【虛式：王】。最大生命值變為原本的 60%。首回合多抽 2 張牌，之後每回合多抽 1 張。'],
    ['vault', '獲得【王之寶庫】。失去 30 點生命，增加 3 格藥水欄並填滿所有空位。'],
    ['leave', dread ? '收起字條' : '相信自己，直接離開']
  ];
  const wrap = document.getElementById('neow-choices');
  wrap.replaceChildren(...choices.filter(([key]) => !dread || key === 'leave').map(([key, text]) => {
    const button = document.createElement('button');
    button.className = 'sts-choice-bar';
    button.disabled = key === 'vault' && G.hp <= 30;
    button.textContent = text + (button.disabled ? '（生命需高於 30）' : '');
    button.onclick = () => pickWang(key);
    return button;
  }));
  showScreen('scr-neow');
}

function pickWang(choice) {
  if (G?.floorSnapshot?.phase !== 'wang') return;
  if (G.dreadMode) {
    if (choice === 'leave') openChestRoom({ ...generateChestLoot(), title: '王條悟留下的寶箱' });
    return;
  }
  if (choice === 'shop') {
    G.gold += 666;
    G.wangWepDebt = true;
    updateTopBar();
    openShopFromData({ ...generateShopData(), isWangShop: true }, true);
  } else {
    if (choice === 'draw') grantRelic('rel_wang_draw');
    if (choice === 'vault' && !grantRelic('rel_wang_vault')) return;
    updateTopBar();
    openMainMap(true);
  }
}

function renderParchmentMap(canvasId, wrapId, interactive) {
  renderMapLegends();
  const M = G.map;
  const rowH = M.isHiddenAct ? 124 : 82;
  const totalH = M.totalFloors * rowH + (M.isHiddenAct ? 200 : 155);
  const canvas = document.getElementById(canvasId);
  canvas.classList.toggle('wide-map', M.columns === 7);
  canvas.style.height = totalH + 'px';
  canvas.innerHTML = M.isFinalAct
    ? `<div class="map-act2-banner" style="border-color:rgba(255,42,109,0.7);color:#ffe4ec;">終幕：???　商人 → 火堆 → ???</div>`
    : M.isHiddenAct
    ? `<div class="map-act2-banner">終焉　商人 → 火堆 → ${M.totalFloors === 4 ? 'Lee 的雙手 → ' : ''}CodeName:Lee</div>`
    : `<div class="map-act2-banner" style="${G.act1Variant === 'human_city' ? 'border-color:rgba(251,191,36,0.68);color:#fde68a;' : ''}">第一章：${getActDisplayName(1)}</div>`;

  const colX = M.columns ? c => 15 + c * 77 / (M.columns - 1) : c => 14 + c * 18;
  const floorY = f => totalH - 65 - (f - 1) * rowH;

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'map-svg');
  svg.setAttribute('viewBox', `0 0 600 ${totalH}`);
  svg.setAttribute('preserveAspectRatio', 'none');

  const reachable = interactive ? new Set(getReachableIds()) : new Set();

  M.edges.forEach(ed => {
    const a = M.nodes[ed.from], b = M.nodes[ed.to];
    const x1 = (colX(a.col) + a.jx) * 6, y1 = floorY(a.floor) + a.jy;
    const x2 = (colX(b.col) + b.jx) * 6, y2 = floorY(b.floor) + b.jy;
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', x1); line.setAttribute('y1', y1);
    line.setAttribute('x2', x2); line.setAttribute('y2', y2);
    const activeEdge = (a.id === G.currentNodeId && reachable.has(b.id));
    line.setAttribute('stroke', activeEdge ? '#b45309' : '#574e40');
    line.setAttribute('stroke-width', activeEdge ? '3.6' : '2.3');
    line.setAttribute('stroke-dasharray', '6 6');
    svg.appendChild(line);
  });
  canvas.appendChild(svg);

  for (let f = 1; f <= M.totalFloors; f++) {
    const tag = document.createElement('div');
    tag.className = 'map-floor-tag';
    tag.style.top = floorY(f) + 'px';
    tag.textContent = M.isFinalAct ? `末${f}` : (M.isHiddenAct ? `終${f}` : (G.hero.roundsPerFloor > 1 ? `R${f * G.hero.roundsPerFloor}` : `F${f}`));
    canvas.appendChild(tag);
  }

  const act1Boss = getEnemyTmpl(G.act1BossId || 'en_boss');
  const labelByType = Object.assign(
    Object.fromEntries(MAP_NODE_META.map(m => [m.type, m.name])),
    {
      boss: act1Boss
        ? `最終首領：${act1Boss.name}${(G.ascension || 0) >= 5 ? '（雙重 Boss：戰勝後將連續迎戰第二位首領）' : ''}`
        : '最終首領',
      final_boss: '終焉「CodeName:Lee」',
      primordial_boss: '???'
    }
  );
  Object.values(M.nodes).forEach(nd => {
    const btn = document.createElement('button');
    const isReach = reachable.has(nd.id);
    const isBossNode = (nd.type === 'boss' || nd.type === 'final_boss' || nd.type === 'primordial_boss');
    const visType = isBossNode ? 'boss' : nd.type;
    btn.className = `map-node mn-${visType}` + (isBossNode ? ' boss-node' : '')
      + (nd.visited ? ' visited' : '') + (isReach ? ' reachable' : '');
    btn.style.left = `${colX(nd.col) + nd.jx}%`;
    btn.style.top = (floorY(nd.floor) + nd.jy) + 'px';
    const revealedType = nd.resolvedType || nd.type;
    const roomLabel = M.isFinalAct && nd.type === 'elite'
      ? `終幕夾擊菁英戰：${(G.act3BossPair || []).map(id => getEnemyTmpl(id)?.name || id).join(' ＋ ') || '隨機兩位第一幕首領'}`
      : M.isHiddenAct && nd.type === 'elite'
      ? '終焉「Lee之左手」與終焉「Lee之右手」'
      : labelByType[revealedType] || revealedType;
    btn.title = `${roomLabel}（${M.isFinalAct ? '終幕 ' : (M.isHiddenAct ? '終焉 ' : '')}第 ${nd.floor} 層）`;
    if (nd.type === 'primordial_boss') {
      btn.innerHTML = `<span class="map-boss-caption" style="color:#ff85a2;">???</span><span class="map-boss-icons"><span class="map-wang-glitched"><img src="${WANG_FORM1_PORTRAIT}" alt="???"></span></span>${nd.visited ? '<span class="map-visited-mark">✓</span>' : ''}`;
    } else if (isBossNode) {
      const bossId = nd.type === 'final_boss' ? 'en_final_boss' : (G.act1BossId || 'en_boss');
      const bossDisplayName = id => id === 'en_hc_boss_twin_sun' ? '王城雙子星' : (getEnemyTmpl(id)?.name || '最終首領');
      const capName = bossDisplayName(bossId);
      const secondBoss = nd.type === 'boss' && G.ascension >= 5 ? G.act1Boss2Id : null;
      const capSuffix = secondBoss ? ' ＋ ' + bossDisplayName(secondBoss) : '';
      if (secondBoss) btn.classList.add('double-boss-node');
      btn.innerHTML = `<span class="map-boss-caption">${capName}${capSuffix}</span><span class="map-boss-icons">${getBossMapIconSVG(bossId)}${secondBoss ? getBossMapIconSVG(secondBoss) : ''}</span>${nd.visited ? '<span class="map-visited-mark">✓</span>' : ''}`;
    } else {
      btn.innerHTML = `${getMapNodeSVG(visType)}${nd.visited ? '<span class="map-visited-mark">✓</span>' : ''}`;
    }
    const canRevisitShop = interactive && !isReach && nd.id === G.currentNodeId && G._shopData && G._shopData.nodeId === G.currentNodeId;
    if (isReach) btn.onclick = () => enterMapNode(nd.id);
    else if (canRevisitShop) {
      btn.style.cursor = 'pointer';
      btn.title = `${roomLabel}（點擊返回商店）`;
      btn.onclick = () => returnToShop();
    }
    canvas.appendChild(btn);
  });

  const wrap = document.getElementById(wrapId);
  const focusFloor = Math.min(M.totalFloors, G.floor + 1);
  setTimeout(() => {
    wrap.scrollTop = Math.max(0, floorY(focusFloor) - wrap.clientHeight * 0.65);
  }, 30);
}

function updateMapReturnShopBtn() {
  const btn = document.getElementById('btn-return-shop');
  if (!btn) return;
  const canReturn = !!(G && G._shopData && G._shopData.nodeId === G.currentNodeId);
  btn.style.display = canReturn ? 'inline-flex' : 'none';
}

function leaveShop() {
  if (!G) return;
  if (G._shopData?.isWangShop) {
    G._shopData = null;
    openMainMap(true);
    return;
  }
  if (G._shopData && !G._shopData.nodeId) G._shopData.nodeId = G.currentNodeId;
  updateTopBar();
  if (G.floor >= G.map.totalFloors) {
    G._shopData = null;
    if (G.act === 2) showEnding(true);
    else finishFirstAct();
    return;
  }
  openMainMap(true);
}

function returnToShop() {
  if (!G || !G._shopData || G._shopData.nodeId !== G.currentNodeId) return;
  openShopFromData(G._shopData, true, false);
}

function leaveLoot() {
  const loot = G.lootState;
  if (loot?.postLeeEnding) {
    G.lootState = null;
    G._returnBattleLoot = null;
    enterFinalEndingAct();
    return;
  }
  G._returnBattleLoot = loot?.battle && loot.items.length ? loot : null;
  finishNode();
}

function returnToBattleLoot() {
  if (G?._returnBattleLoot) openLootScreen(G._returnBattleLoot, false);
}

function openMainMap(doSave = true) {
  const showIntro = G.act === 1 && G.floor === 0 && !G.map.introSeen && doSave;
  if (showIntro) G.map.introSeen = true;
  if (doSave) {
    const shopData = G._shopData?.nodeId === G.currentNodeId ? G._shopData : null;
    const battleLoot = G._returnBattleLoot || null;
    saveFloorSnapshot('map', shopData || battleLoot ? { shopData, battleLoot } : null);
  }
  renderParchmentMap('main-map-canvas', 'main-parchment', true);
  updateMapReturnShopBtn();
  document.getElementById('btn-return-loot').hidden = !G._returnBattleLoot;
  showScreen('scr-map');
  if (showIntro) playActIntro(G.act);
}

async function playActIntro(act = 1, token = actionToken) {
  const intro = document.getElementById('act-intro');
  document.getElementById('act-intro-chapter').textContent = act === 3 ? '終幕' : (act === 2 ? '第二章' : '第一章');
  document.getElementById('act-intro-name').textContent = getActDisplayName(act);
  intro.classList.toggle('human-city-act', act === 1 && !!(G && G.act1Variant === 'human_city'));
  intro.classList.toggle('ending-act', act === 2);
  intro.classList.toggle('final-ending-act', act === 3);
  intro.classList.add('show');
  intro.setAttribute('aria-hidden', 'false');
  await sleep(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 950 : 1800);
  if (token !== actionToken) return;
  intro.classList.remove('show');
  intro.setAttribute('aria-hidden', 'true');
}

function finishFirstAct() {
  if ((G.elitesDefeated || 0) >= 2) {
    enterHiddenTrialAct();
    return;
  }
  saveFloorSnapshot('epilogue');
  playTowerKnockdown();
}

function skipTowerEpilogue() {
  if (!towerEpilogueDoneFn) return;
  const done = towerEpilogueDoneFn;
  towerEpilogueDoneFn = null;
  actionToken++;
  isBusy = false;
  done();
}

async function playTowerKnockdown() {
  const token = ++actionToken;
  isBusy = true;
  const scene = document.getElementById('tower-scene');
  const heroEl = document.getElementById('tower-hero');
  const leeEl = document.getElementById('tower-lee');
  const dlg = document.getElementById('tower-dialog');
  const dlgTxt = document.getElementById('tower-dialog-text');
  const titleEl = document.getElementById('tower-scene-title');
  scene.classList.remove('knockdown', 'dissolving', 'lee-farewell-mode');
  scene.querySelectorAll('.tower-dissolve-mote, .lee-farewell-canvas, .lee-farewell-relic-pop').forEach(m => m.remove());
  dlg.classList.remove('show');
  dlgTxt.textContent = '';
  if (titleEl) titleEl.textContent = '終焉「CodeName:Lee」';
  heroEl.innerHTML = getHeroSpriteSVG(G.hero.id);
  leeEl.innerHTML = getEnemySpriteSVG('boss_final');
  const finish = () => {
    towerEpilogueDoneFn = null;
    isBusy = false;
    showEnding(true, true, false);
  };
  towerEpilogueDoneFn = finish;
  showScreen('scr-tower-epilogue');
  void scene.offsetWidth;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 階段 1：角色對終焉「CodeName:Lee」猛攻輸出（全數無效）
  const strikeLabels = ['0', '無效', '格擋', '0'];
  const strikeColors = ['#fde047', '#38bdf8', '#c084fc', '#f87171'];
  if (!reduced) {
    await sleep(320);
    if (token !== actionToken) return;
    for (let i = 0; i < 4; i++) {
      heroEl.classList.remove('tower-strike'); void heroEl.offsetWidth; heroEl.classList.add('tower-strike');
      await sleep(140);
      if (token !== actionToken) return;
      spawnSlashVFX(leeEl, strikeColors[i]);
      leeEl.classList.remove('tower-hit-guard'); void leeEl.offsetWidth; leeEl.classList.add('tower-hit-guard');
      popUnitText(leeEl, strikeLabels[i], '#94a3b8');
      await sleep(310);
      if (token !== actionToken) return;
    }
  }

  // 階段 2：終焉「CodeName:Lee」台詞 1
  dlgTxt.textContent = '「通訊網路期中考80，還想過我這關?」';
  dlg.classList.add('show');
  await sleep(reduced ? 1200 : 2400);
  if (token !== actionToken) return;

  // 階段 3：終焉「CodeName:Lee」台詞 2
  dlgTxt.textContent = '「至少打倒兩隻菁英，再來見我。通往第二章『終焉』的門，自會為你打開。」';
  await sleep(reduced ? 1200 : 2400);
  if (token !== actionToken) return;

  // 階段 4：一擊震飛角色
  dlg.classList.remove('show');
  scene.classList.add('knockdown');
  await sleep(reduced ? 700 : 1450);
  if (token !== actionToken) return;
  finish();
}

async function playLeeDreadEpilogue() {
  const token = ++actionToken;
  isBusy = true;
  const scene = document.getElementById('tower-scene');
  const heroEl = document.getElementById('tower-hero');
  const leeEl = document.getElementById('tower-lee');
  const dlg = document.getElementById('tower-dialog');
  const dlgTxt = document.getElementById('tower-dialog-text');
  const titleEl = document.getElementById('tower-scene-title');
  scene.classList.remove('knockdown', 'dissolving', 'lee-farewell-mode');
  scene.querySelectorAll('.tower-dissolve-mote, .lee-farewell-canvas, .lee-farewell-relic-pop').forEach(m => m.remove());
  dlg.classList.remove('show');
  dlgTxt.textContent = '';
  if (titleEl) titleEl.textContent = G.dreadMode ? '恐懼終焉 · 征服者' : '終焉「CodeName:Lee」敗退';
  heroEl.innerHTML = getHeroSpriteSVG(G.hero.id);
  leeEl.innerHTML = getEnemySpriteSVG('boss_final');
  const finish = () => {
    towerEpilogueDoneFn = null;
    isBusy = false;
    const unlockedDread = G.ascension >= MAX_ASCENSION_LEVEL && unlockDreadForHero(G.hero.id);
    const unlockedEnding = G.dreadMode && !G.endingMode && unlockEndingForHero(G.hero.id);
    showEnding(true, false, unlockedDread, unlockedEnding);
  };
  towerEpilogueDoneFn = finish;
  showScreen('scr-tower-epilogue');
  void scene.offsetWidth;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  await sleep(reduced ? 250 : 450);
  if (token !== actionToken) return;

  // 終焉「CodeName:Lee」通關台詞
  dlgTxt.textContent = '「想要更進階的挑戰嗎?再來攀登這座塔一次吧。」';
  dlg.classList.add('show');
  await sleep(reduced ? 1300 : 2700);
  if (token !== actionToken) return;

  // 終焉「CodeName:Lee」消逝動畫與粒子飛散
  scene.classList.add('dissolving');
  if (!reduced) {
    const lr = leeEl.getBoundingClientRect();
    const sr = scene.getBoundingClientRect();
    for (let i = 0; i < 24; i++) {
      const mote = document.createElement('div');
      mote.className = 'tower-dissolve-mote';
      const sz = 4 + Math.random() * 6;
      mote.style.width = sz + 'px';
      mote.style.height = sz + 'px';
      mote.style.left = (lr.left - sr.left + lr.width * (0.15 + Math.random() * 0.7)) + 'px';
      mote.style.top = (lr.top - sr.top + lr.height * (0.15 + Math.random() * 0.75)) + 'px';
      mote.style.setProperty('--mx', ((Math.random() - 0.5) * 90).toFixed(1) + 'px');
      mote.style.setProperty('--my', (-(60 + Math.random() * 130)).toFixed(1) + 'px');
      mote.style.animationDelay = (Math.random() * 0.65).toFixed(2) + 's';
      scene.appendChild(mote);
    }
  }
  await sleep(reduced ? 800 : 2250);
  if (token !== actionToken) return;
  finish();
}

function toggleMapOverlay(force) {
  if (!G) return;
  const ov = document.getElementById('map-overlay');
  const open = (force !== undefined) ? force : !ov.classList.contains('open');
  if (open) {
    renderParchmentMap('ov-map-canvas', 'ov-parchment', false);
    ov.classList.add('open');
  } else {
    ov.classList.remove('open');
  }
}

function rollUnknownRoom(odds, previousRoomType, rng = Math.random) {
  let remaining = rng() * 100;
  let result = 'event';
  for (const [type, base] of Object.entries(UNKNOWN_ROOM_WEIGHTS)) {
    if (type === 'shop' && previousRoomType === 'shop') continue;
    remaining -= odds[type] ?? base;
    if (remaining < 0) { result = type; break; }
  }
  const nextOdds = Object.fromEntries(Object.entries(UNKNOWN_ROOM_WEIGHTS).map(([type, base]) =>
    [type, type === result ? base : Math.min(100, (odds[type] ?? base) + base)]
  ));
  return { result, nextOdds };
}

function enterMapNode(nodeId) {
  G._shopData = null;
  G._returnBattleLoot = null;
  const nd = G.map.nodes[nodeId];
  nd.visited = true;
  G.currentNodeId = nodeId;
  G.floor = nd.floor;
  let roomType = nd.type;
  if (roomType === 'event') {
    const unknown = rollUnknownRoom(G.unknownOdds, G.lastRoomType);
    roomType = unknown.result;
    G.unknownOdds = unknown.nextOdds;
    nd.resolvedType = roomType;
  }
  G.lastRoomType = roomType;
  updateTopBar();

  if (['enemy', 'elite', 'boss', 'final_boss', 'primordial_boss'].includes(roomType)) {
    const roomData = createEncounterRoomData(roomType);
    // 在戰鬥開始前立即寫入樓層快照（SL 機制：存的是剛進入此層時的血量與滿血敵人！）
    saveFloorSnapshot('combat', roomData);
    startCombatFromSnapshot(roomData);
  } else if (roomType === 'rest') {
    saveFloorSnapshot('rest');
    showScreen('scr-rest');
  } else if (roomType === 'shop') {
    const shopData = generateShopData();
    saveFloorSnapshot('shop', shopData);
    openShopFromData(shopData, false);
  } else if (roomType === 'treasure') {
    const chestData = generateChestLoot();
    saveFloorSnapshot('chest', chestData);
    openChestRoom(chestData, false);
  } else {
    const isHumanCity = !!(G && G.act === 1 && G.act1Variant === 'human_city');
    const actEvents = GAME_DATA.events.filter(e =>
      e.id === 'ev_black_poodle' || (isHumanCity ? e.id.startsWith('ev_hc_') : !e.id.startsWith('ev_hc_'))
    );
    const eligible = actEvents.filter(e => G.floor >= (EVENT_MIN_FLOOR[e.id] || 1));
    let pool = eligible.filter(e => !G.usedEvents.includes(e.id));
    if (pool.length === 0) pool = eligible;
    const weighted = pool.flatMap(event => event.id === 'ev_black_poodle' && !G.relics.includes('rel_black_poodle')
      ? [event, event, event] : [event]);
    const ev = weighted[Math.floor(Math.random() * weighted.length)];
    G.usedEvents.push(ev.id);
    const eventSeed = (Math.floor(Math.random() * 0xFFFFFFFF) >>> 0) || 1;
    G.eventSeed = eventSeed;
    G.bathVisits = 0;
    saveFloorSnapshot('event', { eventId: ev.id, eventSeed });
    openEventFromId(ev.id, false, eventSeed);
  }
}

function finishNode() {
  if (G) G._shopData = null;
  updateTopBar();
  if (G.floor >= G.map.totalFloors) {
    if (G.act === 3) showPrimordialWangEnding();
    else if (G.act === 2) showEnding(true);
    else finishFirstAct();
    return;
  }
  openMainMap(true);
}

// ==================== 4. 遇敵隱藏規則（前3弱怪、第4起強怪；雙精英A/B不重複） ====================
function getEnemyTmpl(id) { return GAME_DATA.enemies.find(e => e.id === id); }

function createEncounterRoomData(kind, bossPhase = 1, forcedEnemy = null) {
  const ratio = G.floor / G.map.totalFloors;
  const asc4 = ((G.ascension || 0) >= 4);
  const makeEnemy = (id, scale) => {
    const t = getEnemyTmpl(id);
    const hpMul = asc4 ? ((kind === 'elite' || kind === 'boss' || kind === 'final_boss') ? 1.18 : 1.15) : 1;
    let hp;
    if (G.lamentCharges > 0) hp = 1;
    else if (id === 'en_kpa') hp = asc4 ? 112 : 100;
    else if (id === 'en_boss_mitm') hp = asc4 ? 135 : 120;
    else if (id === 'en_hc_boss_inquisitor') hp = asc4 ? 188 : 152;
    else if (id === 'en_hc_boss_automaton') hp = asc4 ? 200 : 162;
    else hp = Math.round(t.baseHp * scale * hpMul);
    const baseAtkScaled = Math.round(t.baseAtk * (0.94 + ratio * 0.28));
    let atk = asc4 ? Math.max(baseAtkScaled + 1, Math.round(baseAtkScaled * 1.15)) : baseAtkScaled;
    if (id === 'en_kpa') atk = asc4 ? 15 : 14;
    else if (id === 'en_boss') atk = asc4 ? 19 : t.baseAtk;
    return {
      ...t,
      uid: Math.random().toString(36).slice(2),
      hp, maxHp: Math.max(hp, 1),
      atk,
      blkBase: Math.round(t.baseBlk * scale),
      block: 0, vuln: 0, weak: 0, poison: 0, str: 0,
      artifact: t.initArtifact || 0, intangible: 0,
      hasImprint: id === 'en_kpa', imprint: 0,
      clockCharge: id === 'en_hc_boss_automaton' ? 0 : undefined,
      turn: 0, intent: null
    };
  };

  let enemies = [];
  if (forcedEnemy) {
    enemies = [makeEnemy(forcedEnemy, 1)];
  } else if (kind === 'primordial_boss') {
    const t = getEnemyTmpl('en_primordial_wang');
    enemies = [{
      ...t,
      uid: Math.random().toString(36).slice(2),
      hp: 666, maxHp: 666, atk: 45, blkBase: 0,
      art: 'boss_wang_form1',
      block: 0, vuln: 0, weak: 0, poison: 0, str: 0,
      artifact: 0, intangible: 0, turn: 0, intent: null
    }];
  } else if (kind === 'final_boss') {
    enemies = [makeEnemy('en_final_boss', 1)];
  } else if (kind === 'elite' && G.act === 3) {
    const pair = (Array.isArray(G.act3BossPair) && G.act3BossPair.length === 2)
      ? G.act3BossPair
      : shuffle(ALL_ACT1_BOSSES).slice(0, 2);
    const makeAct3Boss = (id, flank) => {
      const e = makeEnemy(id, 1);
      const baseSolo = id === 'en_hc_boss_twin_sun' ? Math.round((asc4 ? 171 : 145)) : e.maxHp;
      const scaledHp = (G.lamentCharges > 0) ? 1 : Math.round(baseSolo * 1.25);
      return { ...e, hp: scaledHp, maxHp: Math.max(scaledHp, 1), flank };
    };
    enemies = [makeAct3Boss(pair[0], 'left'), makeAct3Boss(pair[1], 'right')];
  } else if (kind === 'elite' && G.act === 2) {
    enemies = [
      { ...makeEnemy('en_lee_left', 1), flank: 'left' },
      { ...makeEnemy('en_lee_right', 1), flank: 'right' }
    ];
  } else if (kind === 'boss') {
    const bossPool = (G.act1Variant === 'human_city') ? ACT1_HUMAN_CITY_BOSSES : ACT1_CORRIDOR_BOSSES;
    let bid;
    if (bossPhase === 2) {
      bid = (G.act1Boss2Id && G.act1Boss2Id !== G.act1BossId && getEnemyTmpl(G.act1Boss2Id))
        ? G.act1Boss2Id
        : bossPool.find(id => id !== (G.act1BossId || bossPool[0]));
    } else {
      bid = (G.act1BossId && getEnemyTmpl(G.act1BossId))
        ? G.act1BossId
        : bossPool[Math.floor(Math.random() * bossPool.length)];
    }
    if (bid === 'en_hc_boss_twin_sun') {
      enemies = [makeEnemy('en_hc_boss_twin_sun', 1), makeEnemy('en_hc_boss_twin_moon', 1)];
    } else {
      enemies = [makeEnemy(bid, 1)];
    }
  } else if (kind === 'elite') {
    const isHumanCity = (G.act === 1 && G.act1Variant === 'human_city');
    const eliteScale = 0.96 + ratio * 0.24;
    if (isHumanCity) {
      const elitePool = ['hc_council', 'en_hc_sentinel', 'en_hc_puppeteer'];
      const candidates = (G.lastEliteId && elitePool.includes(G.lastEliteId))
        ? elitePool.filter(id => id !== G.lastEliteId)
        : elitePool;
      const picked = candidates[Math.floor(Math.random() * candidates.length)];
      G.lastEliteId = picked;
      if (picked === 'hc_council') {
        enemies = [
          makeEnemy('en_hc_council_tax', eliteScale),
          makeEnemy('en_hc_council_judge', eliteScale),
          makeEnemy('en_hc_council_herald', eliteScale)
        ];
      } else {
        enemies = [makeEnemy(picked, eliteScale)];
      }
    } else {
      // 密文迴廊：3 精英（明文獵手 / 神諭魔像 / 虛影密使），下次必不重複！
      const elitePool = ['en_kpa', 'en_cpa', 'en_nemesis'];
      const candidates = (G.lastEliteId && elitePool.includes(G.lastEliteId))
        ? elitePool.filter(id => id !== G.lastEliteId)
        : elitePool;
      const picked = candidates[Math.floor(Math.random() * candidates.length)];
      G.lastEliteId = picked;
      if (picked === 'en_cpa') {
        const eA = makeEnemy('en_cpa', eliteScale);
        const eB = makeEnemy('en_cpa', eliteScale);
        eA.name = '神諭魔像・甲';
        eA.cpaRole = 'a';
        eB.name = '神諭魔像・乙';
        eB.cpaRole = 'b';
        enemies = [eA, eB];
      } else {
        enemies = [makeEnemy(picked, eliteScale)];
      }
    }
  } else {
    const isHumanCity = (G.act === 1 && G.act1Variant === 'human_city');
    // 隱藏規則：前 3 場普通戰為弱怪池 (Easy Pool)，第 4 場起變為強怪池 (Hard Pool)！
    if (G.normalFightCount < 3) {
      const easyEncounters = isHumanCity ? [
        { key: 'hc_e1', list: [['en_hc_pickpocket', 0.92], ['en_hc_crier', 0.88]] },
        { key: 'hc_e2', list: [['en_hc_guard', 1.05]] },
        { key: 'hc_e3', list: [['en_hc_pigeon', 0.95], ['en_hc_pigeon', 0.90]] },
        { key: 'hc_e4', list: [['en_hc_taxman', 1.06]] },
        { key: 'hc_e5', list: [['en_hc_pickpocket', 0.94], ['en_hc_pigeon', 0.86]] },
        { key: 'hc_e6', list: [['en_hc_guard', 0.90], ['en_hc_crier', 0.85]] },
        { key: 'hc_e7', list: [['en_hc_taxman', 0.92], ['en_hc_pigeon', 0.88]] }
      ] : [
        { key: 'e1', list: [['en_sniff', 0.92], ['en_mod', 0.85]] },
        { key: 'e2', list: [['en_cto', 1.05]] },
        { key: 'e3', list: [['en_sniff', 0.95], ['en_sniff', 0.9]] },
        { key: 'e4', list: [['en_mod', 1.08]] },
        { key: 'e5', list: [['en_mite', 0.95], ['en_sniff', 0.85]] },
        { key: 'e6', list: [['en_leech', 1.05]] },
        { key: 'e7', list: [['en_mite', 0.9], ['en_leech', 0.85]] }
      ];
      const candidates = easyEncounters.filter(x => x.key !== G.lastEasyKey);
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      G.lastEasyKey = chosen.key;
      enemies = chosen.list.map(([id, sc]) => makeEnemy(id, sc));
    } else {
      const hardEncounters = isHumanCity ? [
        { key: 'hc_h1', list: [['en_hc_thug', 0.72], ['en_hc_pickpocket', 0.80], ['en_hc_crier', 0.80]] },
        { key: 'hc_h2', list: [['en_hc_pigeon', 0.90], ['en_hc_pigeon', 0.90], ['en_hc_taxman', 0.88]] },
        { key: 'hc_h3', list: [['en_hc_knight', 1.00]] },
        { key: 'hc_h4', list: [['en_hc_phisher', 0.92], ['en_hc_thug', 0.85]] },
        { key: 'hc_h5', list: [['en_hc_alchemist', 0.90], ['en_hc_guard', 0.88]] },
        { key: 'hc_h6', list: [['en_hc_bell', 0.94], ['en_hc_crier', 0.84]] },
        { key: 'hc_h7', list: [['en_hc_sniper', 0.90], ['en_hc_guard', 0.92]] },
        { key: 'hc_h8', list: [['en_hc_carriage', 1.02]] },
        { key: 'hc_h9', list: [['en_hc_sniper', 0.78], ['en_hc_pigeon', 0.88], ['en_hc_pickpocket', 0.82]] }
      ] : [
        { key: 'h1', list: [['en_jam', 1.0], ['en_sniff', 0.9]] },
        { key: 'h2', list: [['en_forge', 1.08]] },
        { key: 'h3', list: [['en_cca', 0.98], ['en_mod', 0.92]] },
        { key: 'h4', list: [['en_jam', 0.96], ['en_cto', 0.96]] },
        { key: 'h5', list: [['en_hound', 0.95], ['en_mite', 0.95]] },
        { key: 'h6', list: [['en_sentry', 1.05]] },
        { key: 'h7', list: [['en_wraith', 0.95], ['en_leech', 0.95]] },
        { key: 'h8', list: [['en_golem', 1.0], ['en_sniff', 0.88]] },
        { key: 'h9', list: [['en_golem', 1.08]] }
      ];
      const candidates = hardEncounters.filter(x => x.key !== G.lastHardKey);
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      G.lastHardKey = chosen.key;
      enemies = chosen.list.map(([id, sc]) => makeEnemy(id, sc + ratio * 0.18));
    }
    G.normalFightCount++;
  }

  const combatSeed = (Math.floor(Math.random() * 0xFFFFFFFF) >>> 0) || 1;
  return { kind, enemies, consumedLament: (G.lamentCharges > 0), bossPhase: (kind === 'boss' ? bossPhase : 0), combatSeed };
}

function getAllStatusCardIds() {
  return availableCardTemplates().filter(c => c.type === 'status').map(c => c.id);
}

// ==================== 5. 敵人獨立意圖（攻 / 防 / 強化 / 負面完全分開） ====================
function rollEnemyIntent(e) {
  e.turn++;
  const step = e.turn;

  const mkAtk = (baseDamage, hits = 1, nuke = false) => ({
    cat: 'attack', baseDamage: baseDamage + (G.dreadMode && G.act === 2 ? 1 : 0),
    hits, blk: 0, buffStr: 0, buffIntangible: 0, weak: 0, vuln: 0, status: null, nuke,
    icon: nuke ? '💥' : '⚔️'
  });
  const mkDef = (blk) => ({
    cat: 'defend', dmg: 0, hits: 0, blk, buffStr: 0, buffIntangible: 0, weak: 0, vuln: 0, status: null,
    icon: '🛡️', label: `${blk}`,
    tip: `敵人準備防禦，獲得 ${blk} 點格擋`
  });
  const mkBuff = (str, buffIntangible = 0) => ({
    cat: 'buff', dmg: 0, hits: 0, blk: 0, buffStr: str, buffIntangible,
    icon: buffIntangible > 0 ? '👻' : '⬆️'
  });
  const mkDebuff = (opts) => ({
    cat: 'debuff', dmg: 0, hits: 0, blk: 0, buffStr: 0, buffIntangible: 0,
    weak: opts.weak || 0, vuln: opts.vuln || 0, frail: opts.frail || 0,
    poison: opts.poison || 0,
    status: opts.status || null, statusDest: opts.statusDest || 'discard',
    skillName: opts.skillName || '負面干擾',
    icon: '☣️', label: '干擾',
    tip: opts.tip || '敵人準備施加負面效果'
  });

  if (e.behavior === 'black_poodle') {
    if (step === 1) {
      e.intent = {
        ...mkAtk(e.atk, 2), buffStr: 1, weak: 1, frail: 1, poodleRoar: true,
        skillName: '低吼・猛撲',
        tip: '【低吼】施加 1 層虛弱與 1 層脆弱（僅首回合一次），同時發動 2 連擊並獲得 +1 力量！'
      };
    } else {
      e.intent = { ...(step % 2 === 0 ? mkAtk(e.atk + 6) : mkAtk(e.atk, 2)), buffStr: step % 2 === 0 ? 2 : 1 };
    }
    return;
  }
  if (e.behavior === 'lee_left') {
    const cycle = (step - 1) % 4;
    const isDread = !!(G && G.dreadMode);
    if (cycle === 0) e.intent = { ...mkDef(e.blkBase), allyBlock: 6 };
    else if (cycle === 1) e.intent = mkAtk(e.atk + 2);
    else if (cycle === 2) e.intent = mkDebuff({
      skillName: '左手・斷訊', weak: 1, status: 'st_daze',
      statusDest: isDread ? 'draw' : 'discard',
      tip: isDread
        ? '施加 1 層虛弱，並將 1 張干擾雜波放入抽牌堆'
        : '施加 1 層虛弱，並將 1 張干擾雜波放入棄牌堆'
    });
    else e.intent = mkAtk(e.atk);
    return;
  }
  if (e.behavior === 'lee_right') {
    const cycle = (step - 1) % 4;
    if (G && G.dreadMode) {
      // 恐懼模式【終焉「CodeName:Lee」的支配】：與左手於第 2、4 回合同回合群攻夾擊！
      if (cycle === 0) e.intent = mkBuff(1);
      else if (cycle === 1 || cycle === 3) e.intent = mkAtk(Math.floor(e.atk * 0.62), 2);
      else e.intent = mkDef(e.blkBase);
    } else {
      if (cycle === 0 || cycle === 2) e.intent = mkAtk(Math.floor(e.atk * 0.62), 2);
      else if (cycle === 1) e.intent = mkBuff(1);
      else e.intent = mkDef(e.blkBase);
    }
    return;
  }
  if (e.behavior === 'boss_primordial_wang') {
    if (step <= 9) {
      const cyc = (step - 1) % 3;
      if (cyc === 0) {
        e.intent = { ...mkAtk(45, 1, true), skillName: '離散之拳', wangMove: 'fist', tip: '【離散之拳】重擊造成 45 點傷害。' };
      } else if (cyc === 1) {
        e.intent = { ...mkAtk(3, 15), skillName: "Rock'n'Roll", wangMove: 'rock', tip: "【Rock'n'Roll】基礎 3 點傷害 × 15 連擊！" };
      } else {
        e.intent = { ...mkBuff(1), skillName: '讓氣氛更加熱鬧一點吧!', label: '讓氣氛更加熱鬧一點吧! +1', tip: '【讓氣氛更加熱鬧一點吧!】獲得 +1 力量。' };
      }
    } else if (step === 10) {
      e.intent = { ...mkBuff(99), skillName: '一切都結束了', label: '一切都結束了 +99', tip: '【一切都結束了】獲得 +99 力量！下回合發動最終 15 連擊。' };
    } else {
      e.intent = { ...mkAtk(1, 15, true), skillName: '最終 15 連擊', wangFinalBarrage: true, tip: '最終 15 連擊！若能撐下這 15 次攻擊，原初之王將直接敗亡。' };
    }
    return;
  }

  if (e.behavior === 'final_boss') {
    // 終焉首領「CodeName:Lee」：T1 必放「你才是挑戰者」，T2 起 3 回合節奏（3 連斬 → 終焉審判重擊 → 終焉覺醒）
    if (step === 1) {
      const statusIds = getAllStatusCardIds();
      const statusNames = statusIds.map(id => GAME_DATA.cards[id]?.name || id).join('、');
      e.intent = {
        ...mkDebuff({
          skillName: '你才是挑戰者',
          status: statusIds[0] || 'st_corrupt',
          statusDest: 'discard',
          weak: 99,
          vuln: 99,
          tip: `【專屬開場技】往你的棄牌堆塞入目前所有狀態牌（${statusNames}），並施加 99 層虛弱與 99 層易傷！`
        }),
        statusList: statusIds,
        specialLeeChallenger: true
      };
      return;
    }
    const cyc = (step - 2) % 3;
    if (cyc === 0) {
      e.intent = mkAtk(Math.max(3, Math.floor(e.atk * 0.28)), 3);
    } else if (cyc === 1) {
      e.intent = mkAtk(Math.floor(e.atk * 0.92), 1, true);
    } else {
      e.intent = {
        ...mkBuff(2),
        skillName: '終焉覺醒',
        blk: e.blkBase,
        label: '覺醒',
        frail: G.dreadMode ? 1 : 0,
        vuln: G.dreadMode ? 1 : 0,
        artifact: G.dreadMode ? 1 : 0,
        cleanse: G.dreadMode && Math.floor(step / 3) % 2 === 0,
        tip: `【終焉覺醒】獲得 +2 力量與 ${e.blkBase} 點格擋${G.dreadMode ? '，獲得 1 層人工製品並施加 1 層脆弱和 1 層易傷' : ''}${G.dreadMode && Math.floor(step / 3) % 2 === 0 ? '，清除自身負面效果' : ''}`
      };
    }
    return;
  }

  if (e.behavior === 'boss_mitm') {
    const hard = G.ascension >= 4;
    const cycle = (step - 1) % 3;
    const strength = hard ? 3 : 2;
    const packets = hard ? 3 : 2;
    if (cycle === 0) e.intent = mkAtk(hard ? 30 : 25, 1, true);
    else if (cycle === 1) e.intent = {
      ...mkDebuff({ skillName: '封包劫持', tip: `將 ${packets} 張干擾雜波加入你的棄牌堆，並獲得 ${strength} 點力量。` }),
      statusList: Array(packets).fill('st_daze'), buffStr: strength, label: `雜波 ×${packets} · 力量 +${strength}`
    };
    else e.intent = mkAtk(hard ? 15 : 13, 2);
    e.intent.gainIntangible = step % 2 === 0;
    return;
  }

  if (e.behavior === 'boss_ddos') {
    const initial = G.ascension >= 4 ? 15 : 10;
    if (step === 1) {
      e.intent = { ...mkBuff(0), coreInitial: initial, skillName: '核心協議', label: `核心協議 ${initial}`,
        tip: `啟動核心協議，初始值為 ${initial}。` };
    } else {
      const cycle = (step - 2) % 4;
      if (cycle === 0) e.intent = mkDebuff({ skillName: '洪流淹沒', status: 'st_wep', statusDest: 'discard', frail: 2, tip: '塞入「WEP 雜訊」至棄牌堆，並施加 2 層脆弱' });
      else if (cycle === 1) e.intent = mkAtk(Math.max(4, Math.floor(e.atk * 0.40)), 3);
      else if (cycle === 2) e.intent = mkDef(e.blkBase + 5);
      else e.intent = mkBuff(2);
      e.intent.coreGrowth = G.ascension >= 4 ? 5 : 3;
    }
    return;
  }

  if (e.behavior === 'boss') {
    const hard = G.ascension >= 4;
    if (step === 1) {
      e.intent = { ...mkBuff(0), skillName: '暴力破解', label: '暴力破解', bruteForce: hard ? 2 : 1 };
    } else if (e.colossusNextTurn) {
      const cycle = (step - e.colossusNextTurn) % 3;
      if (cycle === 0) e.intent = { ...mkDebuff({ skillName: '強制整理', tip: '下個我方回合最多只能打出一張牌。' }), forcedSort: 1 };
      else if (cycle === 1) e.intent = mkAtk(e.atk, 1, true);
      else e.intent = { ...mkAtk(hard ? 13 : 11, 2), buffStr: 2 };
    } else {
      e.intent = mkAtk(e.atk, 1, true);
    }
    return;
  }

  if (e.behavior === 'sniff') {
    const m = step % 3;
    if (m === 1) e.intent = mkAtk(e.atk);
    else if (m === 2) e.intent = mkDef(e.blkBase);
    else e.intent = mkDebuff({ skillName: '流量嗅探', weak: 2, tip: '對你施加 2 層虛弱（攻擊傷害 -25%）' });
  } else if (e.behavior === 'mod') {
    const m = step % 3;
    if (m === 1) e.intent = mkAtk(e.atk);
    else if (m === 2) e.intent = mkDebuff({ skillName: '封包竄改', status: 'st_corrupt', statusDest: 'discard', frail: 1, tip: '塞入「竄改封包」至棄牌堆，並施加 1 層脆弱（格擋 -25%）' });
    else e.intent = mkAtk(e.atk + 2);
  } else if (e.behavior === 'cto') {
    const m = step % 3;
    if (m === 1) e.intent = mkDef(e.blkBase);
    else if (m === 2) e.intent = mkAtk(e.atk);
    else e.intent = mkBuff(2);
  } else if (e.behavior === 'mite') {
    const m = step % 3;
    if (m === 1) e.intent = mkAtk(e.atk);
    else if (m === 2) e.intent = mkDebuff({ skillName: '雜波干擾', status: 'st_daze', statusDest: 'draw', tip: '塞入 1 張「干擾雜波」（虛無）至抽牌堆' });
    else e.intent = mkDef(e.blkBase);
  } else if (e.behavior === 'leech') {
    const m = step % 3;
    if (m === 1) e.intent = mkAtk(e.atk);
    else if (m === 2) e.intent = mkBuff(2);
    else e.intent = mkAtk(e.atk + 2);
  } else if (e.behavior === 'jam') {
    const m = step % 3;
    if (m === 1) e.intent = mkAtk(e.atk);
    else if (m === 2) e.intent = mkDef(e.blkBase);
    else e.intent = mkDebuff({ skillName: '頻段阻塞', frail: 2, tip: '對你施加 2 層脆弱（卡牌格擋 -25%）' });
  } else if (e.behavior === 'forge') {
    const m = step % 3;
    if (m === 1) e.intent = mkBuff(2);
    else if (m === 2) e.intent = mkAtk(e.atk, 2);
    else e.intent = mkDef(e.blkBase);
  } else if (e.behavior === 'cca') {
    const m = step % 3;
    if (m === 1) e.intent = mkDebuff({ skillName: '逆向滲透', status: 'st_corrupt', statusDest: 'hand', weak: 1, vuln: 1, tip: '塞入「竄改封包」至手牌，並施加 1 層虛弱與 1 層易傷' });
    else if (m === 2) e.intent = mkAtk(e.atk + 2);
    else e.intent = mkDef(e.blkBase);
  } else if (e.behavior === 'hound') {
    const m = step % 3;
    if (m === 1) e.intent = mkAtk(Math.max(4, Math.floor(e.atk * 0.78)), 2);
    else if (m === 2) e.intent = mkDebuff({ skillName: '破防撕咬', vuln: 2, tip: '對你施加 2 層易傷（受到攻擊傷害 +50%）' });
    else e.intent = mkAtk(e.atk + 4);
  } else if (e.behavior === 'sentry') {
    const m = step % 3;
    if (m === 1) e.intent = mkDef(e.blkBase);
    else if (m === 2) e.intent = mkAtk(e.atk + 2);
    else e.intent = mkDebuff({ skillName: '雜訊壓制', status: 'st_wep', statusDest: 'draw', frail: 2, tip: '塞入「WEP 雜訊」至抽牌堆，並施加 2 層脆弱' });
  } else if (e.behavior === 'wraith') {
    const m = step % 3;
    if (m === 1) e.intent = mkDebuff({ skillName: '時序詛咒', weak: 1, vuln: 1, poison: 2, tip: '施加 1 層虛弱、1 層易傷與 2 層侵蝕' });
    else if (m === 2) e.intent = mkAtk(e.atk);
    else e.intent = mkBuff(3);
  } else if (e.behavior === 'golem') {
    const m = step % 4;
    if (m === 1) e.intent = mkDef(e.blkBase);
    else if (m === 2) e.intent = mkAtk(e.atk);
    else if (m === 3) e.intent = mkBuff(2);
    else e.intent = mkAtk(e.atk + 3);
  } else if (e.behavior === 'nemesis') {
    // 虛影密使（平衡型第 3 精英）：每 3 回合進入 1 回合無實體，蓄力回合 0 傷害
    const m = step % 3;
    if (m === 1) e.intent = mkAtk(e.atk);
    else if (m === 2) e.intent = mkBuff(0, 1);
    else if (Math.floor(step / 3) % 2 === 1) e.intent = mkAtk(e.atk + 2);
    else e.intent = mkDebuff({ skillName: '虛空雜波', status: 'st_daze', statusDest: 'draw', weak: 1, tip: '塞入「干擾雜波」（虛無）至抽牌堆，並施加 1 層虛弱' });
  } else if (e.behavior === 'kpa') {
    // 重做明文獵手：T1 沉睡不動 → T2 甦醒 +10 力量（此時開啟 BGM）→ T3 起每回合重擊
    if (step === 1) {
      e.intent = {
        cat: 'sleep', dmg: 0, hits: 0, blk: 0, buffStr: 0, buffIntangible: 0,
        icon: '💤', label: '沉睡', skillName: '沉睡',
        tip: '正在沉睡，本回合什麼也不做。把握時間強化或透過【刻印】疊加增傷！'
      };
    } else if (step === 2) {
      e.intent = {
        ...mkBuff(10), skillName: '獵手甦醒', label: '力量 +10', kpaWakeBgm: true,
        tip: '甦醒並獲得 +10 力量！下回合起每回合都將發動毀滅重擊。'
      };
    } else {
      e.intent = mkAtk(e.atk, 1, true);
    }
  } else if (e.behavior === 'hc_pickpocket') {
    const m = step % 3;
    if (m === 1) e.intent = mkAtk(e.atk);
    else if (m === 2) e.intent = { ...mkDef(e.blkBase), stealGold: 8, label: `${e.blkBase} · 竊金`, tip: `獲得 ${e.blkBase} 點格擋並偷走 8 金幣（擊殺可全額奪回）` };
    else e.intent = mkAtk(e.atk + 2);
  } else if (e.behavior === 'hc_crier') {
    const m = step % 3;
    if (m === 1) e.intent = mkDebuff({ skillName: '虛假廣播', status: 'st_daze', statusDest: 'discard', weak: 1, tip: '塞入「干擾雜波」至棄牌堆並施加 1 層虛弱' });
    else if (m === 2) e.intent = mkAtk(e.atk);
    else e.intent = { ...mkBuff(0), allAllyStr: 1, blk: e.blkBase, label: `全體力+1 · 盾${e.blkBase}`, skillName: '煽動鼓噪', tip: `全體敵人力量 +1，自身獲得 ${e.blkBase} 點格擋` };
  } else if (e.behavior === 'hc_guard') {
    const m = step % 3;
    if (m === 1) e.intent = mkDef(e.blkBase);
    else if (m === 2) e.intent = mkAtk(e.atk);
    else e.intent = mkAtk(e.atk + 2);
  } else if (e.behavior === 'hc_pigeon') {
    const m = step % 3;
    if (m === 2) e.intent = mkBuff(2);
    else e.intent = mkAtk(Math.max(3, Math.floor(e.atk * 0.9)), 2);
  } else if (e.behavior === 'hc_taxman') {
    const m = step % 3;
    if (m === 1) e.intent = mkAtk(e.atk);
    else if (m === 2) e.intent = mkDebuff({ skillName: '苛稅徵收', status: 'st_corrupt', statusDest: 'discard', frail: 1, tip: '施加 1 層脆弱，並將「竄改封包」放入棄牌堆' });
    else e.intent = mkDef(e.blkBase);
  } else if (e.behavior === 'hc_knight') {
    const m = step % 3;
    if (m === 1) e.intent = mkDef(e.blkBase);
    else if (m === 2) e.intent = mkAtk(e.atk + 2, 1, true);
    else e.intent = { ...mkBuff(2), blk: Math.max(6, Math.round(e.blkBase * 0.6)), label: `力+2 · 盾${Math.max(6, Math.round(e.blkBase * 0.6))}`, skillName: '誓盾舉鋒' };
  } else if (e.behavior === 'hc_phisher') {
    const m = step % 3;
    if (m === 1) e.intent = mkDebuff({ skillName: '社交工程', status: 'st_corrupt', statusDest: 'draw', weak: 1, vuln: 1, tip: '塞入「竄改封包」至抽牌堆，並施加 1 層虛弱與 1 層易傷' });
    else if (m === 2) e.intent = mkAtk(Math.max(5, Math.floor(e.atk * 0.62)), 2);
    else e.intent = mkDef(e.blkBase);
  } else if (e.behavior === 'hc_alchemist') {
    const m = step % 3;
    if (m === 1) e.intent = mkDebuff({ skillName: '腐蝕試劑', frail: 2, poison: 2, tip: '施加 2 層脆弱與 2 層侵蝕' });
    else if (m === 2) e.intent = mkAtk(e.atk);
    else e.intent = { ...mkBuff(0), allAllyStr: 1, label: '全體力量 +1', skillName: '秘藥蒸騰', tip: '全體敵人力量 +1' };
  } else if (e.behavior === 'hc_bell') {
    const m = step % 3;
    if (m === 1) e.intent = mkDebuff({ skillName: '午夜鐘鳴', status: 'st_daze', statusDest: 'hand', weak: 1, tip: '往手牌塞入「干擾雜波」並施加 1 層虛弱' });
    else if (m === 2) e.intent = mkAtk(e.atk + 2, 1, true);
    else e.intent = mkDef(e.blkBase);
  } else if (e.behavior === 'hc_thug') {
    const m = step % 3;
    if (m === 1) e.intent = mkAtk(Math.max(4, Math.floor(e.atk * 0.56)), 2);
    else if (m === 2) e.intent = mkBuff(2);
    else e.intent = mkAtk(e.atk + 2);
  } else if (e.behavior === 'hc_sniper') {
    const m = step % 3;
    if (m === 1) e.intent = { ...mkBuff(1), blk: e.blkBase, label: `瞄準 +1力 ${e.blkBase}盾`, skillName: '高塔瞄準' };
    else if (m === 2) e.intent = mkAtk(e.atk + 2, 1, true);
    else e.intent = mkDebuff({ skillName: '標記射擊', vuln: 2, tip: '施加 2 層易傷' });
  } else if (e.behavior === 'hc_carriage') {
    const m = step % 3;
    if (m === 1) e.intent = mkDef(e.blkBase);
    else if (m === 2) e.intent = mkAtk(e.atk + 2, 1, true);
    else e.intent = mkDebuff({ skillName: '路障封鎖', status: 'st_wep', statusDest: 'draw', frail: 2, tip: '往抽牌堆塞入「WEP 雜訊」並施加 2 層脆弱' });
  } else if (e.behavior === 'hc_council_tax') {
    const m = step % 3;
    if (m === 1) e.intent = mkAtk(e.atk);
    else if (m === 2) e.intent = mkDebuff({ skillName: '重稅查封', status: 'st_corrupt', statusDest: 'discard', frail: 2, tip: '施加 2 層脆弱並塞入「竄改封包」至棄牌堆' });
    else e.intent = mkAtk(Math.max(4, Math.floor(e.atk * 0.6)), 2);
  } else if (e.behavior === 'hc_council_judge') {
    const m = step % 3;
    if (m === 1) e.intent = { ...mkDef(e.blkBase), allAllyBlock: 6, label: `全體護陣 +6`, tip: '全體存活議員獲得 6 點格擋' };
    else if (m === 2) e.intent = mkAtk(e.atk + 1, 1, true);
    else e.intent = mkDebuff({ skillName: '定罪宣告', vuln: 2, tip: '施加 2 層易傷' });
  } else if (e.behavior === 'hc_council_herald') {
    const m = step % 3;
    if (m === 1) e.intent = { ...mkBuff(0), allAllyStr: 1, label: '議會鼓舞 +1', skillName: '議會鼓舞', tip: '全體存活議員獲得 +1 力量' };
    else if (m === 2) e.intent = mkDebuff({ skillName: '謠言擴散', status: 'st_daze', statusDest: 'draw', weak: 1, tip: '往抽牌堆塞入「干擾雜波」並施加 1 層虛弱' });
    else e.intent = mkAtk(e.atk);
  } else if (e.behavior === 'hc_sentinel') {
    const hard = G.ascension >= 4;
    if (step % 2 === 1) {
      const blkAmt = hard ? 12 : 10;
      e.intent = { ...mkAtk(hard ? 4 : 3, 3), blk: blkAmt, skillName: '高鳴三連擊', tip: `發動 3 連擊並獲得 ${blkAmt} 點格擋；若擊破其格擋將中斷力量成長並使其易傷！` };
    } else {
      e.intent = { ...mkAtk(hard ? 15 : 12, 1, true), skillName: '沉響重擊', tip: '蓄力重擊！回合結束時若未被破盾則力量 +1。' };
    }
  } else if (e.behavior === 'hc_puppeteer') {
    const hard = G.ascension >= 4;
    const m = step % 3;
    if (m === 1) e.intent = mkDebuff({ skillName: '牽絲干擾', status: 'st_daze', statusDest: 'draw', weak: 1, tip: '往抽牌堆塞入「干擾雜波」並施加 1 層虛弱' });
    else if (m === 2) e.intent = mkAtk(hard ? 7 : 6, 2);
    else e.intent = { ...mkBuff(1), blk: e.blkBase, label: `絲網 +1力 ${e.blkBase}盾`, skillName: '絲網重塑' };
  } else if (e.behavior === 'hc_puppet') {
    e.intent = { ...mkAtk(e.atk, 1), buffStr: 1 };
  } else if (e.behavior === 'hc_boss_inquisitor') {
    const hard = G.ascension >= 4;
    const m = (step - 1) % 4;
    if (m === 0) {
      const corruptList = hard ? ['st_corrupt', 'st_corrupt'] : ['st_corrupt'];
      e.intent = {
        ...mkDebuff({ skillName: '公開審訊', weak: 1, frail: hard ? 2 : 1, tip: `施加 1 層虛弱與 ${hard ? 2 : 1} 層脆弱，並往棄牌堆塞入 ${corruptList.length} 張「竄改封包」` }),
        statusList: corruptList, statusDest: 'discard', label: '公開審訊'
      };
    }
    else if (m === 1) e.intent = mkAtk(hard ? 21 : 16, 1, true);
    else if (m === 2) e.intent = { ...mkBuff(1), blk: hard ? 17 : 13, label: `律法威儀 +1力 ${hard ? 17 : 13}盾`, skillName: '律法威儀', tip: `獲得 +1 力量與 ${hard ? 17 : 13} 點格擋（擊破其格擋可觸發法典動搖施加 1 層虛弱！）` };
    else e.intent = mkAtk(hard ? 7 : 5, 3);
  } else if (e.behavior === 'hc_boss_automaton') {
    const hard = G.ascension >= 4;
    const charge = e.clockCharge || 0;
    if (charge >= 3) {
      e.intent = {
        ...mkAtk(hard ? 34 : 28, 1, true), skillName: '鐘塔大崩鳴', automatonDischarge: true,
        tip: `過載釋放毀滅重擊（${hard ? 34 : 28} 基礎傷害）！隨後充能歸零並自陷 2 層易傷。`
      };
    } else if (charge === 0) {
      e.intent = { ...mkAtk(hard ? 9 : 7, 2), clockGain: 1 };
    } else if (charge === 1) {
      const wepList = hard ? ['st_wep', 'st_wep'] : ['st_wep'];
      e.intent = {
        ...mkDebuff({ skillName: '蒸汽封鎖', tip: `獲得 ${hard ? 18 : 15} 點格擋，往抽牌堆塞入 ${wepList.length} 張「WEP 雜訊」，發條充能 +1` }),
        blk: hard ? 18 : 15, statusList: wepList, statusDest: 'draw', clockGain: 1,
        label: `盾${hard ? 18 : 15} · 雜訊×${wepList.length}`
      };
    } else {
      const strGain = hard ? 2 : 1;
      e.intent = {
        ...mkDebuff({ skillName: '發條超壓', frail: 2, tip: `獲得 +${strGain} 力量、施加 2 層脆弱，發條充能滿層（下回合釋放鐘塔大崩鳴！）` }),
        buffStr: strGain, clockGain: 1, label: `力量 +${strGain} · 脆弱 +2`
      };
    }
  } else if (e.behavior === 'hc_boss_twin_sun') {
    const hard = G.ascension >= 4;
    const m = (step - 1) % 3;
    if (m === 0) e.intent = mkAtk(hard ? 8 : 7, 2);
    else if (m === 1) e.intent = { ...mkBuff(e._eclipseAwakened ? 2 : 1), blk: hard ? 12 : 10, label: `曜日蓄鋒 +${e._eclipseAwakened ? 2 : 1}力`, skillName: '曜日蓄鋒' };
    else e.intent = mkAtk(hard ? 19 : 16, 1, true);
  } else if (e.behavior === 'hc_boss_twin_moon') {
    const hard = G.ascension >= 4;
    const m = (step - 1) % 3;
    if (m === 0) e.intent = {
      ...mkDebuff({ skillName: '月幕結界', status: 'st_corrupt', statusDest: 'discard', tip: `全體友軍獲得 ${hard ? 10 : 8} 格擋，並塞入「竄改封包」至棄牌堆` }),
      allAllyBlock: hard ? 10 : 8, label: `全體盾+${hard ? 10 : 8}`
    };
    else if (m === 1) e.intent = mkDebuff({ skillName: '月蝕低語', weak: 1, frail: 1, tip: '施加 1 層虛弱與 1 層脆弱' });
    else e.intent = { ...mkAtk(hard ? 6 : 5, 2), allAllyStr: 1 };
  } else { // cpa（雙體神諭魔像：甲/乙錯位 3 回合循環，每回合必為不同意圖）
    const m = step % 3;
    const cpaDebuff = () => mkDebuff({ skillName: '密文神諭', status: 'st_corrupt', statusDest: 'hand', frail: 1, tip: '塞入「竄改封包」至手牌，並施加 1 層脆弱' });
    if (e.cpaRole === 'a') {
      if (m === 1) e.intent = mkAtk(e.atk + 1);
      else if (m === 2) e.intent = mkDef(e.blkBase);
      else e.intent = cpaDebuff();
    } else {
      if (m === 1) e.intent = cpaDebuff();
      else if (m === 2) e.intent = mkAtk(e.atk + 1);
      else e.intent = mkDef(e.blkBase);
    }
  }
}

// ==================== 6. 回合橫幅過場動畫 & 戰鬥流程 ====================
async function showTurnBanner(mainText, subText, token) {
  const b = document.getElementById('turn-banner');
  document.getElementById('tb-banner-main').textContent = mainText;
  document.getElementById('tb-banner-sub').textContent = subText;
  b.classList.remove('play');
  void b.offsetWidth;
  b.classList.add('play');
  await animSleep(540);
  if (token === actionToken) b.classList.remove('play');
}

function tickIncenseBurner() {
  if (!G || !G.combat || !G.relics.includes('rel_incense')) return;
  G.incenseCount = ((G.incenseCount || 0) + 1) % 6;
  if (G.incenseCount === 0) {
    G.combat.intangible += 1;
    const hEl = document.getElementById('hero-unit');
    pulseAura(hEl, 'aura-pulse-purple');
    popUnitText(hEl, '🪔 無實體 +1!', '#e2e8f0');
  }
  updateTopBar();
}

async function startCombatFromSnapshot(roomData) {
  const token = ++actionToken;
  isBusy = true;
  cancelCardDrag();
  if (typeof ensureExhaustFxCanvas === 'function') { ensureExhaustFxCanvas(); getExhaustFxSprites(); }

  const enemies = deepClone(roomData.enemies);
  markEnemiesSeen(enemies.map(e => e.id));
  const act1Dread = (G.dreadMode && G.act === 1 && roomData.kind !== 'boss') ? getActiveDreadDominion() : null;
  const act2Dread = G.dreadMode && G.act === 2;
  enemies.forEach(e => {
    if (typeof e.artifact !== 'number') e.artifact = e.initArtifact || 0;
    if (typeof e.intangible !== 'number') e.intangible = 0;
    const strength = Number(e.str);
    e.str = Number.isFinite(strength) ? strength : 0;
    if (e.id === 'en_boss_mitm') {
      e.artifact = 1;
      const baseMitm = G.ascension >= 4 ? 135 : 120;
      if (e.maxHp !== 1) e.hp = e.maxHp = G.act === 3 ? Math.round(baseMitm * 1.25) : baseMitm;
    }
    if (e.id === 'en_lee_left' || e.id === 'en_lee_right') e.artifact = G.dreadMode ? 2 : 1;
    if (e.id === 'en_boss') {
      e.atk = G.ascension >= 4 ? 19 : getEnemyTmpl(e.id).baseAtk;
      e.bruteDamage = 0;
      e.bruteThreshold = G.ascension >= 4 ? 90 : 76;
      e.bruteForce = 0;
    }
    if (act2Dread) {
      const bonusHp = Math.round(e.maxHp * 0.05);
      e.maxHp += bonusHp;
      e.hp += bonusHp;
      e.blkBase += 1;
    }
    if (e.id === 'en_kpa') {
      e.hasImprint = true;
      e.imprint = 0;
    }
    if (e.id === 'en_hc_boss_automaton') {
      e.clockCharge = 0;
    }
    if (e.id === 'en_final_boss') {
      e.invincibleCap = Math.floor(e.maxHp / 5);
      e.invincibleLeft = e.invincibleCap;
    }
    if (act1Dread) {
      if (act1Dread.id === 'dread_colossus') e.str += 2;
      else if (act1Dread.id === 'dread_mitm' || act1Dread.id === 'dread_twins') e.artifact += 1;
      else if (act1Dread.id === 'dread_inquisitor') e.block += 10;
      else if (act1Dread.id === 'dread_automaton') { e.str += 1; e.block += 6; }
    }
    rollEnemyIntent(e);
  });
  if (roomData.consumedLament && G.lamentCharges > 0) {
    G.lamentCharges--;
    updateTopBar();
  }
  if (G.relics.includes('rel_bloodkey')) {
    const bkLoss = calcTungstenLoss(3);
    if (bkLoss > 0) G.hp = Math.max(1, G.hp - bkLoss);
  }

  const isFinalAes = (G.hero.id === 'AES' && (roomData.kind === 'boss' || roomData.kind === 'final_boss'));
  const stage3 = 0;

  let startEnergy = G.hero.energy;
  if (G.relics.includes('rel_fips')) startEnergy += 1;
  if (G.relics.includes('rel_iv')) startEnergy += 1;

  // 固定種子洗牌（SL 機制重開同一場戰鬥時，牌堆順序與重洗順序維持完全一致）
  const combatSeed = (typeof roomData.combatSeed === 'number' && roomData.combatSeed !== 0)
    ? (roomData.combatSeed >>> 0)
    : (((G.floor || 1) * 2654435761 + (G.battlesWon || 0) * 1597334677 + G.deck.length * 97 + 1) >>> 0);
  const shuffleRng = createSeededRng(combatSeed);
  const combatRng = createSeededRng((combatSeed ^ 0x85EBCA6B) >>> 0);

  const deckCopies = G.deck.map(card => ({ ...card }));
  const initDrawPile = G.tutorial ? deckCopies.reverse() : shuffle(deckCopies, shuffleRng);
  // 進階等級 1：每場戰鬥開始時，於抽牌堆塞入 1 張「進階之災」（詛咒｜永恆、虛無）
  if ((G.ascension || 0) >= 1) {
    const bane = cloneCard('cur_ascenders_bane');
    const insIdx = Math.floor(shuffleRng() * (initDrawPile.length + 1));
    initDrawPile.splice(insIdx, 0, bane);
    markCardsSeen([bane.id]);
  }
  if (G.wangWepDebt) {
    for (let i = 0; i < 2; i++) initDrawPile.splice(Math.floor(shuffleRng() * (initDrawPile.length + 1)), 0, cloneCard('st_wep'));
    markCardsSeen(['st_wep']);
  }
  const innateCards = initDrawPile.filter(card => card.innate);

  const startArtifact = (G.relics.includes('rel_clockwork') ? 1 : 0)
    + (G.relics.includes('rel_panacea_core') ? 1 : 0);
  const handshakeActive = G.relics.includes('rel_handshake') && G.hp <= G.maxHp * 0.5;
  const startBlock = (G.relics.includes('rel_ca') ? 6 : 0)
    + (G.relics.includes('rel_panacea_core') ? 8 : 0)
    + (handshakeActive ? 10 : 0)
    + (G.relics.includes('rel_load_balancer') ? Math.min(12, Math.max(0, enemies.length - 1) * 8) : 0);

  G.combat = {
    kind: roomData.kind,
    bossPhase: roomData.bossPhase || (roomData.kind === 'boss' ? 1 : 0),
    bossBgmStarted: false,
    kpaBgmStarted: false,
    combatSeed, shuffleRng, combatRng,
    enemies,
    pet: G.relics.includes('rel_black_poodle') ? { hp: 6, maxHp: 6, damage: 6 + Math.floor(combatRng() * 2) } : null,
    facingFlank: enemies.some(e => e.flank === 'right') ? 'right' : null,
    turnNum: 1,
    energy: startEnergy,
    maxEnergy: G.hero.energy,
    block: startBlock,
    vuln: 0, weak: 0, frail: 0, poison: 0,
    enemyTurnVuln: null, forcedSort: 0,
    drawPile: initDrawPile.filter(card => !card.innate).concat(innateCards),
    hand: [], discardPile: [], exhaustPile: [],
    playedThisTurn: 0, atkCounter: 0, nextAtkBonus: 0,
    turnAtkCount: 0, turnSkillCount: 0, turnExhaustCount: 0,
    bonusStr: (G.relics.includes('rel_mutagen') ? 3 : 0) + (handshakeActive ? 1 : 0),
    tempStr: G.relics.includes('rel_mutagen') ? 3 : 0,
    dexterity: 0, urnHealed: 0,
    artifact: startArtifact, intangible: 0, panaceaUsed: false,
    firstAtkDone: false, firstSkillDone: false, phoenixUsed: false,
    packetBufferUsed: false, cipherWedgeUsed: false, rollbackUsed: false, necroUsed: false, ringletUsed: false,
    desStance: 'L',
    tdesStage: stage3, tdesPlayed: 0, drawLocked: false,
    powerExhaustDraw: 0, powerExhaustBlock: 0, powerBlockDamage: 0, barricade: false,
    aesSteps: [false, false, false, false], isFinalAes, aesBurstThisTurn: false,
    powerRetain: 0, powerAes: 0,
    powerDesMirror: 0, powerDesOverload: 0, powerDesOverloadBlock: 0, powerTdesEternal: 0, powerTdesExploitWeakness: 0, powerTdesVoid: 0,
    powerDesFlow: 0, powerDesBlade: 0, powerDesExhaust: 0, powerTdesDraw: 0,
    powerAesMana: 0, powerAesArch: 0,
    powerDesParity: 0, turnStanceChanges: 0,
    powerTdesGate: 0, powerAesInverse: 0, litNewStepThisTurn: false,
    pendingCardDraw: 0, nextTurnExtraDraw: 0, nextTurnExtraEnergy: 0, inTurnEnd: false
  };

  // Boss 戰與明文獵手先行預載對應音軌，待甦醒／開戰時無縫響起
  if (roomData.kind === 'boss' || roomData.kind === 'final_boss' || roomData.kind === 'primordial_boss') {
    getOrCreateBgmAudio(getBossBgmTrackKey(G.combat));
  } else if (roomData.kind === 'elite' && enemies.some(e => e.id === 'en_kpa')) {
    getOrCreateBgmAudio('elite');
  }
  const endBtnInit = document.getElementById('btn-end-turn');
  if (endBtnInit) endBtnInit.disabled = true;
  document.getElementById('hero-sprite').innerHTML = getHeroSpriteSVG(G.hero.id);
  const fanInit = document.getElementById('hand-fan');
  if (fanInit) fanInit.innerHTML = '';
  const ewInit = document.getElementById('enemies-wrap');
  if (ewInit) ewInit.dataset.uids = '';
  if (roomData.kind === 'primordial_boss' && enemies[0]) {
    enemies[0]._introHidden = true;
  }
  renderCombat();
  showScreen('scr-combat');

  if (roomData.kind === 'primordial_boss' && enemies[0]) {
    const ok = await playWangFinalBossIntro(enemies[0], token);
    if (!ok || token !== actionToken) return;
  }

  for (const enemy of enemies) {
    if (G.relics.includes('rel_salt')) applyEnemyDebuff(enemy, 'weak', 1);
    if (G.relics.includes('rel_red_mask')) applyEnemyDebuff(enemy, 'vuln', 1);
    if (G.relics.includes('rel_toxic_stream')) applyEnemyDebuff(enemy, 'poison', 3);
  }
  renderCombat();
  if (allEnemiesDefeated(enemies)) { isBusy = false; winCombat(); return; }

  const isDoubleBoss = (roomData.kind === 'boss' && (G.ascension || 0) >= 5);
  const bannerTitle = G.tutorial ? '實戰教學'
    : roomData.kind === 'primordial_boss' ? '終幕 · 原初之王'
    : isDoubleBoss
    ? ((G.combat.bossPhase === 2) ? '雙重首領 (2/2)' : '首領戰 (1/2)')
    : '戰鬥開始';
  const activeDom = (G.dreadMode && (G.act === 2 || roomData.kind !== 'boss')) ? getActiveDreadDominion() : null;
  const bannerSub = (isDoubleBoss && G.combat.bossPhase === 2)
    ? `${enemies[0].name} 緊接登場！`
    : activeDom
      ? `第 1 回合 · 👁️ ${activeDom.name}`
      : (G.ascension > 0 ? `第 1 回合 · 進階 Lv.${G.ascension}` : '第 1 回合');
  await showTurnBanner(bannerTitle, bannerSub, token);
  if (token !== actionToken) return;

  if (act1Dread) {
    const hEl = document.getElementById('hero-unit');
    if (act1Dread.id === 'dread_colossus') popUnitText(hEl, '👁️ 支配：敵全體力量 +2', '#f0abfc');
    else if (act1Dread.id === 'dread_mitm' || act1Dread.id === 'dread_twins') popUnitText(hEl, '👁️ 支配：敵全體人工製品 +1', '#f0abfc');
    else if (act1Dread.id === 'dread_inquisitor') popUnitText(hEl, '👁️ 支配：敵全體格擋 +10', '#f0abfc');
    else if (act1Dread.id === 'dread_automaton') popUnitText(hEl, '👁️ 支配：敵全體 +1力 +6盾', '#f0abfc');
    else popUnitText(hEl, `👁️ ${act1Dread.name}生效中`, '#f0abfc');
  } else if (act2Dread) {
    const dreadMsg = roomData.kind === 'elite' ? '敵人強化，雙手同步夾擊！' : '敵人生命、攻擊、格擋強化！';
    popUnitText(document.getElementById('hero-unit'), `👁️ Lee 的支配：${dreadMsg}`, '#f0abfc');
  }

  if ((G.ascension || 0) >= 1) {
    popUnitText(document.getElementById('hero-unit'), '🔥 進階之災已混入抽牌堆', '#fb7185');
  }
  tickIncenseBurner();
  renderCombat();

  if (G.relics.includes('rel_hourglass')) {
    G.combat.enemies.forEach(e => { if (e.hp > 0) hitEnemy(e, 3, true); });
    renderCombat();
    if (allEnemiesDefeated(G.combat.enemies)) { isBusy = false; winCombat(); return; }
  }

  const initDraw = 5 + (G.relics.includes('rel_ip') ? 1 : 0) + (G.relics.includes('rel_wang_draw') ? 2 : 0);
  await drawCardsAnimated(Math.max(initDraw, innateCards.length), token, Math.max(HAND_LIMIT, innateCards.length));
  if (token !== actionToken) return;

  // 事件遺物：秘典索引（開戰將 1 張隨機 0 費本職業能力牌加入手牌）
  if (G.relics.includes('rel_enchiridion')) {
    const pwrPool = availableCardTemplates().filter(c => c.hero === G.hero.id && c.type === 'power');
    if (pwrPool.length > 0) {
      const chosen = pwrPool[Math.floor((G.combat.combatRng ? G.combat.combatRng() : Math.random()) * pwrPool.length)];
      const enchCard = cloneCard(chosen.id);
      enchCard.cost = 0;
      markCardsSeen([enchCard.id]);
      if (G.combat.hand.length < HAND_LIMIT) G.combat.hand.push(enchCard);
      else G.combat.drawPile.push(enchCard);
      popUnitText(document.getElementById('hero-unit'), `📗 秘典索引：${enchCard.name} 0費!`, '#4ade80');
      renderCombat();
    }
  }
  if (G.relics.includes('rel_mutagen')) {
    popUnitText(document.getElementById('hero-unit'), '🧬 突變力量 +3!', '#fb923c');
  }

  // 商店遺物：萬用鑰匙圈（首回合隨機 1 張手牌費用變 0）
  if (G.relics.includes('rel_keyring') && G.combat.hand.length > 0) {
    const costCards = G.combat.hand.filter(c => c.cost > 0 && c.type !== 'status' && c.type !== 'curse');
    if (costCards.length > 0) {
      const pick = costCards[Math.floor((G.combat.combatRng ? G.combat.combatRng() : Math.random()) * costCards.length)];
      pick.cost = 0;
      popUnitText(document.getElementById('hero-unit'), `🗝️ ${pick.name} 0費!`, '#2dd4bf');
      renderCombat();
    }
  }

  isBusy = false;
  document.getElementById('btn-end-turn').disabled = false;
  if (G.tutorial) renderCombat();
}

async function drawCardsAnimated(n, token, handLimit = HAND_LIMIT) {
  const C = G.combat;
  if (C.drawLocked) return;
  const drawBtn = document.getElementById('btn-draw-pile');
  for (let i = 0; i < n; i++) {
    if (token !== actionToken || !G || !G.combat) return;
    if (C.hand.length >= handLimit) break;
    if (C.drawPile.length === 0) {
      if (C.discardPile.length === 0) break;
      C.drawPile = shuffle(C.discardPile, C.shuffleRng || Math.random);
      C.discardPile = [];
      if (G.relics.includes('rel_abacus')) {
        gainPlayerBlock(C, 6);
        popUnitText(document.getElementById('hero-unit'), '🧮 +6盾', '#38bdf8');
      }
    }
    const card = C.drawPile.pop();
    card._justDrawn = true;
    C.hand.push(card);
    if (card.type === 'status' && !C.packetBufferUsed && G.relics.includes('rel_packet_buffer')) {
      C.packetBufferUsed = true;
      gainPlayerBlock(C, 4);
      n++;
      popUnitText(document.getElementById('hero-unit'), '🧰 封包緩衝 +4盾 +1牌', '#38bdf8');
    }
    if (drawBtn) {
      drawBtn.classList.remove('pulse'); void drawBtn.offsetWidth; drawBtn.classList.add('pulse');
    }
    renderCombat();
    await animSleep(48);
    card._justDrawn = false;
  }
  if (token === actionToken && G && G.combat) renderCombat();
}

function spawnDiscardFly(startX, startY) {
  const ghost = document.createElement('div');
  ghost.className = 'fly-discard';
  ghost.style.left = (startX - 45) + 'px';
  ghost.style.top = (startY - 63) + 'px';
  document.body.appendChild(ghost);
  const disc = document.getElementById('btn-discard-pile');
  const rect = disc.getBoundingClientRect();
  requestAnimationFrame(() => {
    ghost.style.left = (rect.left + 8) + 'px';
    ghost.style.top = (rect.top + 8) + 'px';
    ghost.style.transform = 'scale(0.25) rotate(28deg)';
    ghost.style.opacity = '0.15';
  });
  setTimeout(() => {
    ghost.remove();
    disc.classList.remove('pulse'); void disc.offsetWidth; disc.classList.add('pulse');
  }, 310);
}

let exhaustFxCanvas = null, exhaustFxCtx = null, exhaustFxRaf = 0, exhaustFxSprites = null;
const exhaustFxParticles = [];
let exhaustFxLastTs = 0, exhaustPulseTimer = 0;

function getExhaustFxSprites() {
  if (exhaustFxSprites) return exhaustFxSprites;
  const mkOrb = (c0, c1) => {
    const c = document.createElement('canvas'); c.width = 24; c.height = 24;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(12, 12, 1, 12, 12, 11);
    grd.addColorStop(0, c0); grd.addColorStop(0.45, c1); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 24, 24);
    return c;
  };
  exhaustFxSprites = {
    fire: [mkOrb('#fef08a', '#fbbf24'), mkOrb('#fde047', '#fb923c'), mkOrb('#fdba74', '#ef4444')],
    eth:  [mkOrb('#fef08a', '#f0abfc'), mkOrb('#f5d0fe', '#c084fc'), mkOrb('#e879f9', '#fb923c')]
  };
  return exhaustFxSprites;
}

function ensureExhaustFxCanvas() {
  if (!exhaustFxCanvas || !exhaustFxCanvas.isConnected) {
    exhaustFxCanvas = document.createElement('canvas');
    exhaustFxCanvas.id = 'exhaust-fx-canvas';
    document.body.appendChild(exhaustFxCanvas);
    exhaustFxCtx = exhaustFxCanvas.getContext('2d', { alpha: true });
  }
  const lowPower = document.documentElement.classList.contains('android-low-power');
  const vw = Math.max(1, window.innerWidth), vh = Math.max(1, window.innerHeight);
  const maxW = lowPower ? 540 : 960;
  const scale = Math.min(1, maxW / vw);
  const cw = Math.max(1, Math.round(vw * scale)), ch = Math.max(1, Math.round(vh * scale));
  if (exhaustFxCanvas.width !== cw || exhaustFxCanvas.height !== ch) {
    exhaustFxCanvas.width = cw; exhaustFxCanvas.height = ch;
  }
  return { scale, cw, ch };
}

function stepExhaustFxLoop(now) {
  if (exhaustFxParticles.length === 0 || !exhaustFxCanvas || !exhaustFxCanvas.isConnected) {
    if (exhaustFxCtx && exhaustFxCanvas) exhaustFxCtx.clearRect(0, 0, exhaustFxCanvas.width, exhaustFxCanvas.height);
    exhaustFxRaf = 0;
    return;
  }
  exhaustFxRaf = requestAnimationFrame(stepExhaustFxLoop);
  const dt = Math.min(0.05, Math.max(0.001, (now - exhaustFxLastTs) * 0.001));
  exhaustFxLastTs = now;
  const { scale, cw, ch } = ensureExhaustFxCanvas();
  const ctx = exhaustFxCtx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  for (let i = exhaustFxParticles.length - 1; i >= 0; i--) {
    const p = exhaustFxParticles[i];
    if (p.delay > 0) { p.delay -= dt; continue; }
    p.age += dt;
    if (p.age >= p.dur) {
      exhaustFxParticles[i] = exhaustFxParticles[exhaustFxParticles.length - 1];
      exhaustFxParticles.pop();
      continue;
    }
    const t = p.age / p.dur;
    const ease = 1 - Math.pow(1 - t, 2.4);
    const x = p.x0 + p.dx * ease;
    const y = p.y0 + p.dy * ease;
    const alpha = t < 0.15 ? (t / 0.15) : (1 - (t - 0.15) / 0.85);
    if (p.kind === 0) {
      const sz = p.sz * (1.15 - 0.85 * t);
      ctx.globalAlpha = alpha;
      ctx.drawImage(p.spr, x - sz, y - sz, sz * 2, sz * 2);
    } else {
      ctx.globalAlpha = alpha * 0.88;
      ctx.fillStyle = p.isEth ? '#c084fc' : '#a8a29e';
      const w = p.w * (1 - 0.55 * t), h = p.h * (1 - 0.55 * t);
      ctx.fillRect(x - w * 0.5, y - h * 0.5, w, h);
    }
  }
  ctx.globalAlpha = 1;
}

function spawnExhaustEmberVFX(card, startX, startY, delayMs = 0) {
  const vw = window.innerWidth, vh = window.innerHeight;
  const cx = Math.max(90, Math.min(vw - 90, startX || (vw * 0.5)));
  const cy = Math.max(120, Math.min(vh - 130, startY || (vh * 0.58)));
  const isEth = !!(card && card.ethereal);
  const lowPower = document.documentElement.classList.contains('android-low-power');

  const run = () => {
    // 先讀取按鈕位置再寫入 DOM，完全避免強制同步佈局重排（Forced Reflow）
    const exBtn = document.getElementById('btn-exhaust-pile');
    const exRect = exBtn ? exBtn.getBoundingClientRect() : { left: vw - 50, top: vh - 130, width: 48, height: 48 };
    const exX = exRect.left + exRect.width * 0.5;
    const exY = exRect.top + exRect.height * 0.5;

    // 1. 實體卡牌由下往上焦化焚毀（純 GPU transform/opacity，零 layout/paint 凍結）
    const wrap = document.createElement('div');
    wrap.className = 'exhaust-ember-wrap' + (isEth ? ' is-ethereal' : '');
    wrap.style.left = cx + 'px';
    wrap.style.top = cy + 'px';
    const shell = document.createElement('div');
    shell.className = 'exhaust-card-shell';
    if (card) {
      shell.appendChild(buildCardElement(card, null, true, -1, false, null, true));
    }
    const veil = document.createElement('div');
    veil.className = 'exhaust-burn-overlay';
    shell.appendChild(veil);
    wrap.appendChild(shell);
    document.body.appendChild(wrap);

    // 2. 餘燼火星與焦灰交由單一離屏貼圖 GPU Canvas 繪製（零額外 DOM 節點與 box-shadow）
    const sprSet = isEth ? getExhaustFxSprites().eth : getExhaustFxSprites().fire;
    const sparkN = lowPower ? 12 : 18;
    const ashN = lowPower ? 4 : 6;
    if (exhaustFxParticles.length < 180) {
      for (let i = 0; i < sparkN; i++) {
        const ox = cx + (Math.random() - 0.5) * 116;
        const oy = cy + (Math.random() - 0.35) * 140;
        const toPile = (i < 5);
        exhaustFxParticles.push({
          kind: 0,
          x0: ox, y0: oy,
          dx: toPile ? (exX - ox + (Math.random() - 0.5) * 24) : ((Math.random() - 0.5) * 150),
          dy: toPile ? (exY - oy + (Math.random() - 0.5) * 24) : (-(75 + Math.random() * 145)),
          sz: 5 + Math.random() * 6,
          dur: toPile ? (0.62 + Math.random() * 0.2) : (0.72 + Math.random() * 0.36),
          age: 0, delay: Math.random() * 0.22,
          spr: sprSet[i % sprSet.length], isEth
        });
      }
      for (let i = 0; i < ashN; i++) {
        exhaustFxParticles.push({
          kind: 1,
          x0: cx + (Math.random() - 0.5) * 110,
          y0: cy + (Math.random() - 0.3) * 130,
          dx: (Math.random() - 0.5) * 140,
          dy: -(55 + Math.random() * 115),
          w: 4 + Math.random() * 5, h: 3 + Math.random() * 4,
          dur: 0.78 + Math.random() * 0.3,
          age: 0, delay: 0.08 + Math.random() * 0.22, isEth
        });
      }
    }
    ensureExhaustFxCanvas();
    if (!exhaustFxRaf) {
      exhaustFxLastTs = performance.now();
      exhaustFxRaf = requestAnimationFrame(stepExhaustFxLoop);
    }

    if (!exhaustPulseTimer) {
      exhaustPulseTimer = setTimeout(() => { exhaustPulseTimer = 0; pulseExhaustBtn(); }, 540);
    }
    setTimeout(() => { wrap.remove(); }, 860);
  };

  if (delayMs > 0) setTimeout(run, delayMs);
  else run();
}

function pulseExhaustBtn() {
  const exBtn = document.getElementById('btn-exhaust-pile');
  if (!exBtn) return;
  exBtn.classList.remove('pulse');
  requestAnimationFrame(() => { if (exBtn.isConnected) exBtn.classList.add('pulse'); });
}

// 統一消耗入口：所有手動消耗、狀態清除、回合末虛無消耗皆經由此處觸發烈焰餘燼動畫與 3DES 連動！
function exhaustCard(card, showVfx = true, startX = 0, startY = 0, delayMs = 0) {
  const C = G && G.combat;
  if (!C || !card) return;
  C.exhaustPile.push(card);
  C.turnExhaustCount++;
  if (showVfx) spawnExhaustEmberVFX(card, startX || window.innerWidth * 0.5, startY || window.innerHeight * 0.62, delayMs);
  else pulseExhaustBtn();

  if (C.powerExhaustBlock > 0) gainPlayerBlock(C, C.powerExhaustBlock);
  if (!C.drawLocked) {
    if (C.inTurnEnd) C.nextTurnExtraDraw += C.powerExhaustDraw;
    else C.pendingCardDraw += C.powerExhaustDraw;
  }
  // 3DES 能力【虛無共鳴】連動：每有牌消耗，獲得格擋並對隨機敵人造成傷害
  if (C.powerTdesVoid > 0) {
    const gain = C.powerTdesVoid;
    gainPlayerBlock(C, gain);
    const alive = C.enemies.filter(e => e.hp > 0);
    if (alive.length > 0) hitEnemy(alive[Math.floor(C.combatRng() * alive.length)], gain, true);
    popUnitText(document.getElementById('hero-unit'), '✨ 虛無共鳴!', '#e879f9');
  }
  // 回合末消耗觸發的抽牌延到下回合。
  if (C.turnExhaustCount <= 2) {
    const extraDraw = C.powerTdesDraw + C.powerDesExhaust;
    gainPlayerBlock(C, C.powerDesExhaust * 3);
    if (C.inTurnEnd) C.nextTurnExtraDraw += extraDraw;
    else C.pendingCardDraw += extraDraw;
  }
  // 罕見遺物【餘燼骨灰盒】：每消耗 1 牌回 2 生命（每戰最多 8）
  if (G.relics.includes('rel_ash_urn') && C.urnHealed < 8) {
    const addH = Math.min(2, 8 - C.urnHealed);
    C.urnHealed += addH;
    G.hp = Math.min(G.maxHp, G.hp + addH);
    popUnitText(document.getElementById('hero-unit'), `⚱️ +${addH}HP`, '#4ade80');
  }
}

// 敵人 / 效果塞牌展示動畫：先展示塞入的實體卡牌與目的地標籤，再飛入抽牌堆 / 棄牌堆 / 手牌
function setLeeAwakenedPortrait(img) {
  img.addEventListener('error', () => { img.src = LEE_ORIGINAL_PORTRAIT; }, { once: true });
  img.src = LEE_AWAKENED_PORTRAIT;
}

const LEE_CINEMATIC_MS = 3000;
const LEE_ATTACK_TIMING = {
  triple: { duration: 1500, impacts: [360, 690, 1030] },
  heavy: { duration: 1800, impacts: [980] }
};

async function playLeeTransformation(title, token) {
  const effect = document.createElement('div');
  effect.className = 'lee-cinematic lee-transformation';
  effect.setAttribute('aria-hidden', 'true');
  effect.style.setProperty('--lee-duration', LEE_CINEMATIC_MS + 'ms');
  effect.innerHTML = `
    <div class="lee-transform-sigil"></div>
    <div class="lee-transform-surge"></div>
    <div class="lee-transform-embers"></div>
    <div class="lee-transform-stage">
      <img class="lee-transform-old" src="${LEE_ORIGINAL_PORTRAIT}" alt="">
      <img class="lee-transform-new" alt="">
    </div>
    <div class="lee-transform-wave"></div>
    <div class="lee-transform-copy">
      <span>終焉 · CodeName:Lee</span>
      <strong>${title}</strong>
    </div>`;
  setLeeAwakenedPortrait(effect.querySelector('.lee-transform-new'));
  document.body.appendChild(effect);
  await sleep(LEE_CINEMATIC_MS);
  effect.remove();
  return token === actionToken;
}

function beginLeeAttackAnimation(isHeavy, target) {
  const move = isHeavy ? 'heavy' : 'triple';
  const { duration, impacts } = LEE_ATTACK_TIMING[move];
  const effect = document.createElement('div');
  effect.className = 'lee-cinematic lee-attack lee-' + move;
  effect.setAttribute('aria-hidden', 'true');
  effect.style.setProperty('--lee-duration', duration + 'ms');
  const anchor = target.getBoundingClientRect();
  effect.style.setProperty('--strike-x', (anchor.left + anchor.width * 0.5) + 'px');
  effect.style.setProperty('--strike-y', (anchor.top + anchor.height * 0.46) + 'px');
  effect.innerHTML = `
    <div class="lee-attack-veil"></div>
    <div class="lee-attack-name">${isHeavy ? '終焉審判' : '終焉三連斬'}</div>
    <div class="lee-impact">${isHeavy
      ? '<i class="lee-judgment-charge"></i><i class="lee-judgment-beam"></i><i class="lee-judgment-wave"></i>'
      : impacts.map((impact, index) => `<i class="lee-attack-slash" style="--delay:${impact - 80}ms;--angle:${[-34, 30, -5][index]}deg"></i>`).join('')}
    </div>`;
  if (isHeavy) effect.style.setProperty('--judgment-impact', (impacts[0] - 70) + 'ms');
  const started = performance.now();
  document.body.appendChild(effect);
  const waitUntil = ms => sleep(Math.max(0, started + ms - performance.now()));
  return {
    waitForImpact: index => waitUntil(impacts[index]),
    finish: async () => {
      await waitUntil(duration);
      effect.remove();
    }
  };
}

async function playLeeSkillCutin(title, sub, token = actionToken) {
  const wrap = document.createElement('div');
  wrap.className = 'lee-skill-cutin tone-awaken';
  wrap.innerHTML = `
    <div class="lee-cutin-ring"></div>
    <div class="lee-cutin-band">
      <div class="lee-cutin-copy">
        <div class="lee-cutin-kicker">終焉「CodeName:Lee」 · 專屬奧義</div>
        <div class="lee-cutin-title">「${title}」</div>
        <div class="lee-cutin-sub">${sub}</div>
      </div>
      <img class="lee-cutin-portrait" alt="">
    </div>`;
  setLeeAwakenedPortrait(wrap.querySelector('.lee-cutin-portrait'));
  document.body.appendChild(wrap);
  const waitMs = fastModeEnabled ? 760 : 1320;
  await sleep(waitMs);
  wrap.remove();
  return token === actionToken;
}

const WANG_STATIC_GRAYS = ['#9696a0', '#b4b4be', '#d2d2dc', '#ebebfa'];
function drawWangStaticFrame(canvas, ctx, intensity, darkVeil = true) {
  const lowPower = document.documentElement.classList.contains('android-low-power');
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  const dw = Math.min(w, lowPower ? 420 : 560);
  const dh = Math.min(h, lowPower ? 240 : 315);
  if (canvas.width !== dw || canvas.height !== dh) {
    canvas.width = dw;
    canvas.height = dh;
  }
  canvas.style.opacity = String(Math.max(0, Math.min(1, intensity)));
  ctx.clearRect(0, 0, dw, dh);
  if (darkVeil && intensity > 0.52) {
    ctx.fillStyle = '#090510';
    ctx.globalAlpha = Math.min(0.98, (intensity - 0.52) * 2.15);
    ctx.fillRect(0, 0, dw, dh);
  }
  const blocks = Math.floor(lowPower ? (65 + intensity * 210) : (85 + intensity * 360));
  const grayAlpha = 0.18 + intensity * 0.76;
  const pinkAlpha = 0.25 + intensity * 0.65;
  const cyanAlpha = 0.22 + intensity * 0.62;
  for (let i = 0; i < blocks; i++) {
    const bw = 4 + Math.random() * (24 + intensity * 72);
    const bh = 2 + Math.random() * (5 + intensity * 14);
    const bx = Math.random() * dw;
    const by = Math.random() * dh;
    const r = Math.random();
    if (r < 0.64) {
      ctx.fillStyle = WANG_STATIC_GRAYS[(Math.random() * 4) | 0];
      ctx.globalAlpha = grayAlpha;
    } else if (r < 0.83) {
      ctx.fillStyle = '#ff1e56';
      ctx.globalAlpha = pinkAlpha;
    } else {
      ctx.fillStyle = '#00f0ff';
      ctx.globalAlpha = cyanAlpha;
    }
    ctx.fillRect(bx, by, bw, bh);
  }
  if (intensity > 0.35) {
    const tears = Math.floor(intensity * (lowPower ? 6 : 9));
    for (let t = 0; t < tears; t++) {
      ctx.fillStyle = (t & 1) === 0 ? '#ff2a6d' : '#00f0ff';
      ctx.globalAlpha = (t & 1) === 0 ? intensity * 0.45 : intensity * 0.4;
      ctx.fillRect(0, Math.random() * dh, dw, 1 + Math.random() * 4);
    }
  }
  ctx.globalAlpha = 1;
}

function animateWangStaticRamp(canvas, fromVal, toVal, durationMs, token) {
  const ctx = canvas.getContext('2d');
  const start = performance.now();
  return new Promise(resolve => {
    function step(now) {
      if (token !== actionToken) { resolve(false); return; }
      const p = Math.min(1, (now - start) / Math.max(1, durationMs));
      const eased = fromVal < toVal ? (p * p * (3 - 2 * p)) : (1 - Math.pow(1 - p, 2));
      const val = fromVal + (toVal - fromVal) * eased;
      drawWangStaticFrame(canvas, ctx, val, true);
      if (p < 1) requestAnimationFrame(step);
      else resolve(true);
    }
    requestAnimationFrame(step);
  });
}

let wangAuraGlyphs = null;
function buildWangAuraGlyphs() {
  if (wangAuraGlyphs) return wangAuraGlyphs;
  const chars = ['0', '1', 'A', 'F', '#', '?', '%', '!'];
  const cols = ['#38e8ff', '#ff2a6d', '#fde047'];
  wangAuraGlyphs = cols.map(col => chars.map(ch => {
    const c = document.createElement('canvas');
    c.width = 12; c.height = 14;
    const g = c.getContext('2d');
    g.font = 'bold 10px monospace';
    g.textBaseline = 'middle';
    g.fillStyle = col;
    g.fillText(ch, 2, 7);
    return c;
  }));
  return wangAuraGlyphs;
}

function startWangBossAuraLoop(canvas) {
  if (!canvas || canvas.dataset.auraRunning === '1') return;
  canvas.dataset.auraRunning = '1';
  const ctx = canvas.getContext('2d', { alpha: true });
  const glyphs = buildWangAuraGlyphs();
  const lowPower = document.documentElement.classList.contains('android-low-power');
  const maxBars = lowPower ? 8 : 14;
  const maxSparks = lowPower ? 22 : 42;
  const bars = [];
  const sparks = [];
  const cols = ['#38e8ff', '#ff2a6d', '#fde047'];
  let w = 1, h = 1;
  const syncAuraSize = () => {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.round(rect.width));
    h = Math.max(1, Math.round(rect.height));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  };
  syncAuraSize();
  window.addEventListener('resize', syncAuraSize);
  let lastTs = performance.now();

  function loop(now) {
    if (!canvas.isConnected) {
      window.removeEventListener('resize', syncAuraSize);
      return;
    }
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) * 0.001));
    lastTs = now;
    const fScale = dt * 60;
    if (w <= 1 || h <= 1) syncAuraSize();
    ctx.clearRect(0, 0, w, h);
    const cx = w * 0.5, cy = h * 0.5;

    if (Math.random() < 0.35 * fScale && bars.length < maxBars) {
      const side = Math.random() < 0.5 ? -1 : 1;
      bars.push({
        x: cx + side * (w * 0.16 + Math.random() * w * 0.24) - w * 0.08,
        y: cy + (Math.random() - 0.5) * h * 0.78,
        bw: w * (0.08 + Math.random() * 0.16),
        bh: 2 + Math.random() * 5,
        life: 0.08 + Math.random() * 0.10,
        col: Math.random() < 0.45 ? '#00f0ff' : (Math.random() < 0.72 ? '#ff1e56' : '#f8fafc')
      });
    }
    for (let i = bars.length - 1; i >= 0; i--) {
      const b = bars[i];
      ctx.fillStyle = b.col;
      ctx.globalAlpha = Math.min(0.85, b.life * 7.5);
      ctx.fillRect(b.x, b.y, b.bw, b.bh);
      b.x += (Math.random() - 0.5) * 4 * fScale;
      b.life -= dt;
      if (b.life <= 0) { bars[i] = bars[bars.length - 1]; bars.pop(); }
    }

    if (sparks.length < maxSparks) {
      const ang = Math.random() * Math.PI * 2;
      const ci = Math.random() < 0.4 ? 0 : (Math.random() < 0.8 ? 1 : 2);
      sparks.push({
        x: cx + Math.cos(ang) * (w * 0.22 + Math.random() * w * 0.18),
        y: cy + Math.sin(ang) * (h * 0.26 + Math.random() * h * 0.18),
        vx: (Math.random() - 0.5) * 38,
        vy: -(24 + Math.random() * 64),
        sz: 2 + Math.random() * 3,
        life: 1,
        decay: 0.9 + Math.random() * 0.9,
        gSpr: Math.random() < 0.34 ? glyphs[ci][(Math.random() * glyphs[ci].length) | 0] : null,
        col: cols[ci]
      });
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.decay * dt;
      if (p.life <= 0) { sparks[i] = sparks[sparks.length - 1]; sparks.pop(); continue; }
      ctx.globalAlpha = p.life * 0.88;
      if (p.gSpr) ctx.drawImage(p.gSpr, p.x, p.y);
      else { ctx.fillStyle = p.col; ctx.fillRect(p.x, p.y, p.sz, p.sz); }
    }
    ctx.globalAlpha = 1;
  }
  requestAnimationFrame(loop);
}

async function playWangSkillCutin(title, sub, token = actionToken) {
  const wrap = document.createElement('div');
  wrap.className = 'lee-skill-cutin tone-awaken';
  wrap.innerHTML = `
    <div class="lee-cutin-ring" style="border-color:#ff2a6d;box-shadow:0 0 36px #ff2a6d,inset 0 0 32px #00f0ff77;"></div>
    <div class="lee-cutin-band" style="border-color:rgba(255,42,109,0.85);background:linear-gradient(90deg,rgba(12,6,24,0.96),rgba(78,10,42,0.94),rgba(12,6,24,0.96));">
      <div class="lee-cutin-copy">
        <div class="lee-cutin-kicker" style="color:#67e8f9;">原初之王 · 王條悟</div>
        <div class="lee-cutin-title" style="text-shadow:0 0 18px #ff2a6d,2px 0 0 #00f0ff;">「${title}」</div>
        <div class="lee-cutin-sub">${sub}</div>
      </div>
      <img class="lee-cutin-portrait" src="${WANG_FORM2_PORTRAIT}" alt="原初之王:王條悟">
    </div>`;
  document.body.appendChild(wrap);
  const waitMs = fastModeEnabled ? 820 : 1450;
  await sleep(waitMs);
  wrap.remove();
  return token === actionToken;
}

async function playWangFinalBossIntro(boss, token) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ov = document.createElement('div');
  ov.className = 'wang-intro-overlay';
  ov.innerHTML = `
    <div class="wang-rift-void"></div>
    <div class="wang-rift-crack"></div>
    <img class="wang-intro-form1" src="${WANG_FORM1_PORTRAIT}" alt="王條悟">
    <div class="wang-intro-dlg">
      <div class="sp">???</div>
      <div class="tx">「沒想到你有這個能耐走到這裡，那麼，我們開始吧?」</div>
    </div>
    <div class="wang-intro-callout">
      <span>PRIMORDIAL SOVEREIGN</span>
      <strong>原初之王：王條悟</strong>
    </div>`;
  const noiseCanvas = document.createElement('canvas');
  noiseCanvas.className = 'wang-noise-canvas';
  document.body.appendChild(ov);
  document.body.appendChild(noiseCanvas);

  const f1 = ov.querySelector('.wang-intro-form1');
  const dlg = ov.querySelector('.wang-intro-dlg');
  const sp = ov.querySelector('.wang-intro-dlg .sp');
  const callout = ov.querySelector('.wang-intro-callout');

  const cleanup = () => {
    ov.remove();
    noiseCanvas.remove();
  };

  try {
    // 階段 1：從畫面中間撕裂整個世界（約 3 秒）
    await sleep(60);
    if (token !== actionToken) { cleanup(); return false; }
    ov.classList.add('rift-open');
    await sleep(reduced ? 1200 : 3000);
    if (token !== actionToken) { cleanup(); return false; }

    // 階段 2：雜訊王條悟從裂縫現身 → 顯露真面目並對話
    f1.classList.add('emerged');
    await sleep(reduced ? 450 : 950);
    if (token !== actionToken) { cleanup(); return false; }
    f1.classList.add('revealed');
    sp.textContent = '王條悟';
    dlg.classList.add('show');
    await sleep(reduced ? 1200 : 2600);
    if (token !== actionToken) { cleanup(); return false; }

    // 階段 3：雜訊逐漸產生直到整個畫面被包圍（約 5 秒）
    const ok1 = await animateWangStaticRamp(noiseCanvas, 0, 1, reduced ? 1600 : 5000, token);
    if (!ok1 || token !== actionToken) { cleanup(); return false; }

    // 轉換至型態 2 並在此刻正式響起最終戰 BGM！
    boss._introHidden = false;
    boss.art = 'boss_wang_form2';
    renderCombat();
    if (G && G.combat) {
      G.combat.bossBgmStarted = true;
      syncBgmForScreen('scr-combat');
    }
    ov.classList.add('phase-reveal');
    ov.querySelector('.wang-rift-crack').style.opacity = '0';
    f1.style.display = 'none';
    dlg.classList.remove('show');
    callout.classList.add('show');

    // 階段 4：雜訊漸漸消散（約 5 秒），展現原初之王型態 2
    const ok2 = await animateWangStaticRamp(noiseCanvas, 1, 0, reduced ? 1600 : 5000, token);
    if (!ok2 || token !== actionToken) { cleanup(); return false; }
    callout.classList.remove('show');
    cleanup();

    // 階段 5：先手施放「你才是挑戰者+」（99 層易傷、99 層虛弱、99 層脆弱）
    const cutinOk = await playWangSkillCutin('你才是挑戰者+', '易傷 +99 · 虛弱 +99 · 脆弱 +99', token);
    if (!cutinOk || token !== actionToken) return false;

    const C = G.combat;
    const hEl = document.getElementById('hero-unit');
    const debuffs = [['vuln', 99, '易傷'], ['weak', 99, '虛弱'], ['frail', 99, '脆弱']];
    const applied = [];
    let blocked = 0;
    for (const [k, amt, lbl] of debuffs) {
      if (applyPlayerDebuff(C, k, amt)) applied.push(`${lbl} +${amt}`);
      else blocked++;
    }
    if (applied.length > 0 && !C.rollbackUsed && G.relics.includes('rel_rollback_index')) {
      C.rollbackUsed = true;
      C.nextTurnExtraEnergy += 1;
      C.nextTurnExtraDraw += 1;
      popUnitText(hEl, '⏪ 下回 +1能 +1牌', '#fbbf24');
    }
    if (blocked > 0 && applied.length === 0) {
      pulseAura(hEl, 'aura-pulse-gold');
      showHeroEffectAnim('你才是挑戰者+', `人工製品抵禦 ×${blocked}！`, 'block');
    } else {
      const txt = blocked > 0 ? `${applied.join(' · ')}（人工製品抵禦 ×${blocked}）` : applied.join(' · ');
      pulseAura(hEl, 'aura-pulse-purple');
      showHeroEffectAnim('你才是挑戰者+', txt, 'debuff');
    }
    renderCombat();
    await sleep(reduced ? 500 : 1100);
    return token === actionToken;
  } catch (err) {
    cleanup();
    return false;
  }
}

async function injectStatusCard(cardId, dest, sourceEl, token) {
  const C = G && G.combat;
  if (!C) return;
  const cardObj = cloneCard(cardId);
  const destMeta = {
    draw:    { label: '📜 塞入抽牌堆', cls: 'idp-draw',    btnId: 'btn-draw-pile' },
    discard: { label: '🗑️ 塞入棄牌堆', cls: 'idp-discard', btnId: 'btn-discard-pile' },
    hand:    { label: '✋ 塞入手牌',   cls: 'idp-hand',    btnId: null }
  }[dest] || { label: '🗑️ 塞入棄牌堆', cls: 'idp-discard', btnId: 'btn-discard-pile' };

  const srcRect = sourceEl ? sourceEl.getBoundingClientRect() : null;
  const startX = srcRect ? (srcRect.left + srcRect.width / 2) : (window.innerWidth * 0.68);
  const startY = srcRect ? (srcRect.top + srcRect.height * 0.4) : (window.innerHeight * 0.42);
  const midX = window.innerWidth * 0.5;
  const midY = window.innerHeight * 0.40;

  const wrap = document.createElement('div');
  wrap.className = 'inject-card-wrap';
  wrap.style.left = startX + 'px';
  wrap.style.top = startY + 'px';
  wrap.innerHTML = `<div class="inject-dest-pill ${destMeta.cls}">${destMeta.label}</div>`;
  wrap.appendChild(buildCardElement(cardObj, null, true));
  document.body.appendChild(wrap);

  // 階段 1：從來源彈出到畫面中央清楚展示卡牌與目的地
  requestAnimationFrame(() => {
    wrap.style.left = midX + 'px';
    wrap.style.top = midY + 'px';
    wrap.classList.add('show');
  });
  await animSleep(560);
  if (token !== actionToken || !G || !G.combat) { wrap.remove(); return; }

  // 階段 2：縮小並飛向抽牌堆 / 棄牌堆 / 手牌區
  let endX = window.innerWidth / 2, endY = window.innerHeight - 95;
  const targetBtn = destMeta.btnId ? document.getElementById(destMeta.btnId) : null;
  if (targetBtn) {
    const r = targetBtn.getBoundingClientRect();
    endX = r.left + r.width / 2;
    endY = r.top + r.height / 2;
  }
  wrap.classList.remove('show');
  wrap.classList.add('flying');
  wrap.style.left = endX + 'px';
  wrap.style.top = endY + 'px';

  await animSleep(250);
  wrap.remove();
  if (token !== actionToken || !G || !G.combat) return;

  if (dest === 'draw') {
    const idx = Math.floor((C.shuffleRng ? C.shuffleRng() : Math.random()) * (C.drawPile.length + 1));
    C.drawPile.splice(idx, 0, cardObj);
  } else if (dest === 'hand' && C.hand.length < HAND_LIMIT) {
    C.hand.push(cardObj);
  } else {
    C.discardPile.push(cardObj);
  }

  if (targetBtn) {
    targetBtn.classList.remove('pulse'); void targetBtn.offsetWidth; targetBtn.classList.add('pulse');
  }
  renderCombat();
}

function spawnSlashVFX(unitEl, color = '#fde047') {
  if (!unitEl) return;
  const fx = document.createElement('div');
  fx.className = 'slash-vfx';
  fx.innerHTML = `<svg viewBox="0 0 120 120" width="120" height="120">
    <path d="M16 102 Q58 46 108 16 Q72 64 26 108 Z" fill="${color}" stroke="#fff" stroke-width="2.5"/>
  </svg>`;
  unitEl.appendChild(fx);
  setTimeout(() => fx.remove(), 350);
}

function popUnitText(el, txt, color) {
  if (!el) return;
  const d = document.createElement('div');
  d.className = 'dmg-pop';
  d.style.color = color;
  d.textContent = txt;
  el.appendChild(d);
  setTimeout(() => d.remove(), 850);
}

function pulseAura(el, cls) {
  if (!el) return;
  el.classList.remove(cls);
  requestAnimationFrame(() => { if (el.isConnected) el.classList.add(cls); });
}

function showHeroEffectAnim(skillName, subText, tone = 'debuff') {
  const host = document.getElementById('hero-sprite') || document.getElementById('hero-unit');
  if (!host) return;
  const wrap = document.createElement('div');
  wrap.className = `hero-fx-overlay tone-${tone}`;
  wrap.innerHTML = `
    <div class="hero-fx-ring"></div>
    <div class="hero-fx-plate">
      <div class="hero-fx-name">${skillName}</div>
      ${subText ? `<div class="hero-fx-sub">${subText}</div>` : ''}
    </div>
  `;
  host.appendChild(wrap);
  setTimeout(() => wrap.remove(), 1920);
}

// ==================== 7. 拖曳出牌系統 (Drag-to-Play + 曲線箭頭) ====================
function cardNeedsSingleTarget(card) {
  return !card.aoe && (card.type === 'attack' ||
    (card.type === 'skill' && (card.vuln > 0 || card.weak > 0 || card.poison > 0 || card.special === 'counter_8')));
}

function isCardUnplayable(card) {
  return card.type === 'curse' || card.special === 'unplayable';
}

function cardPlayBlockReason(card, C) {
  if (C.forcedSort > 0 && C.playedThisTurn >= 1) return '強制整理：本回合最多只能打出一張牌。';
  if (isCardUnplayable(card)) return card.ethereal ? '無法打出，回合結束時消耗。' : '這張牌無法打出。';
  const phase = G?.tutorial?.phase;
  if (phase && phase !== 'practice' && card.id !== COMBAT_TUTORIAL_ROLES[G.hero.id][phase]) {
    return '請依照實戰教學提示操作。';
  }
  if (C.playedThisTurn >= 3 && C.hand.some(c => c.special === 'curse_play_limit')) {
    return '資源死鎖：本回合已打出 3 張牌。';
  }
  return '';
}

function cacheEnemyHitRects() {
  const C = G && G.combat;
  if (!C) return [];
  const list = [];
  for (let i = 0; i < C.enemies.length; i++) {
    const en = C.enemies[i];
    if (!isEnemyTargetable(en)) continue;
    const el = document.getElementById('enemy-' + en.uid);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    list.push({ idx: i, el, left: r.left - 34, right: r.right + 34, top: r.top - 34, bottom: r.bottom + 34 });
  }
  return list;
}

function hitTestCachedEnemies(rects, x, y) {
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return r.idx;
  }
  return -1;
}

function beginCardDrag(e, handIdx, cardEl) {
  if (activeDrag || isBusy || !G || !G.combat || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const C = G.combat;
  const card = C.hand[handIdx];
  if (!card) return;

  const blockReason = cardPlayBlockReason(card, C);
  if (blockReason) {
    popUnitText(document.getElementById('hero-unit'), blockReason, '#e879f9');
    return;
  }
  if (card.cost > C.energy) {
    const orb = document.getElementById('energy-orb');
    orb.classList.remove('no-energy'); void orb.offsetWidth; orb.classList.add('no-energy');
    popUnitText(document.getElementById('hero-unit'), '能量不足！', '#fbbf24');
    return;
  }

  e.preventDefault();
  hideInfoPopup();
  hideEventCardHoverPreview();
  const rect = cardEl.getBoundingClientRect();
  const needsTarget = cardNeedsSingleTarget(card);

  cardEl.classList.add('dragging-source');
  document.getElementById('hand-fan').classList.add('is-dragging');

  const ghost = buildCardElement(card, null, true, -1, true, null);
  ghost.classList.remove('sts-card-static');
  ghost.classList.add('sts-card-drag-ghost');
  ghost.style.position = 'fixed';
  ghost.style.left = '0px';
  ghost.style.top = '0px';
  ghost.style.margin = '0';
  ghost.style.pointerEvents = 'none';
  ghost.style.zIndex = '85';
  ghost.style.transition = 'none';
  ghost.style.transformOrigin = 'top left';
  ghost.style.boxShadow = '0 0 24px rgba(216, 181, 102, 0.8), 0 14px 28px rgba(0,0,0,0.9)';

  const ghostWrap = document.getElementById('drag-ghost-wrap');
  ghostWrap.innerHTML = '';
  ghostWrap.appendChild(ghost);

  const gw = ghost.offsetWidth || 136;
  const gh = ghost.offsetHeight || 190;
  const heroEl = document.getElementById('hero-unit');
  const hr = heroEl ? heroEl.getBoundingClientRect() : null;
  const heroRect = hr ? { left: hr.left - 26, right: hr.right + 26, top: hr.top - 26, bottom: hr.bottom + 26 } : null;
  const enemyRects = cacheEnemyHitRects();
  const dropZoneEl = document.getElementById('drag-drop-zone');

  activeDrag = {
    card, cardEl, ghost, needsTarget,
    gw, gh, enemyRects, heroEl, heroRect, dropZoneEl,
    vw: window.innerWidth, vh: window.innerHeight, pointerId: e.pointerId,
    originX: rect.left + rect.width / 2,
    originY: rect.top + rect.height / 2,
    curX: e.clientX,
    curY: e.clientY,
    pointerType: e.pointerType || 'mouse',
    hoveredEnemyIdx: -1,
    hoveredEnemyEl: null,
    hoveredHero: false,
    prevInZone: false,
    rafId: 0
  };

  if (needsTarget) {
    const anchorX = activeDrag.vw / 2;
    const anchorY = activeDrag.vh - Math.min(240, gh + 44);
    activeDrag.anchorX = anchorX;
    activeDrag.anchorY = anchorY;
    ghost.style.transform = `translate3d(${(anchorX - gw / 2).toFixed(1)}px, ${(anchorY - 24).toFixed(1)}px, 0) scale(1.06)`;
  } else if (dropZoneEl) {
    dropZoneEl.classList.toggle('touch-drop', e.pointerType === 'touch');
    dropZoneEl.classList.add('show', 'card-drop');
    layoutCardDropZone(activeDrag);
  }
  flushCardDragFrame();

  window.addEventListener('pointermove', updateCardDrag);
  window.addEventListener('pointerup', finishCardDrag, true);
  window.addEventListener('pointercancel', cancelCardDrag);
  window.addEventListener('contextmenu', cancelDragOnRightClick);
}

function findEnemyAtPoint(x, y) {
  const C = G.combat;
  if (!C) return -1;
  for (let i = 0; i < C.enemies.length; i++) {
    const en = C.enemies[i];
    if (!isEnemyTargetable(en)) continue;
    const el = document.getElementById('enemy-' + en.uid);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    const pad = 34;
    if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad) {
      return i;
    }
  }
  return -1;
}

function drawTargetingArrow(x1, y1, x2, y2, locked) {
  const mx = (x1 + x2) / 2;
  const my = Math.min(y1, y2) - Math.max(90, Math.abs(x2 - x1) * 0.25);
  renderDragArrowSVG(x1, y1, mx, my, x2, y2, locked, '14 10');
}

function isPointOverHero(x, y) {
  const el = document.getElementById('hero-unit');
  if (!el) return false;
  const r = el.getBoundingClientRect();
  const pad = 26;
  return (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad);
}

function layoutCardDropZone(drag) {
  const zone = drag.dropZoneEl;
  if (drag.needsTarget || !zone) return;
  const scene = zone.parentElement.getBoundingClientRect();
  const stage = document.getElementById('battle-stage').getBoundingClientRect();
  const hand = document.getElementById('hand-fan').getBoundingClientRect();
  const gap = Math.max(4, Math.min(12, scene.height * 0.018));
  // Keep the lower edge above the hand and inside the upper part of the scene.
  const bottom = Math.min(stage.bottom, hand.top - gap, scene.top + scene.height * 0.72);
  zone.style.bottom = (scene.bottom - bottom) + 'px';
  drag.dropRect = zone.getBoundingClientRect();
}

function isInsideCardDropZone(rect, x, y) {
  return !!rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

function flushCardDragFrame() {
  if (!activeDrag) return;
  activeDrag.rafId = 0;
  const { ghost, needsTarget, gw, gh, enemyRects, heroEl, heroRect, dropZoneEl, dropRect, curX, curY, pointerType } = activeDrag;
  let hitIdx = -1;

  if (needsTarget) {
    hitIdx = hitTestCachedEnemies(enemyRects, curX, curY);
    if (hitIdx !== activeDrag.hoveredEnemyIdx) {
      if (activeDrag.hoveredEnemyEl) activeDrag.hoveredEnemyEl.classList.remove('drop-hover');
      activeDrag.hoveredEnemyIdx = hitIdx;
      const hitEntry = (hitIdx >= 0) ? enemyRects.find(r => r.idx === hitIdx) : null;
      activeDrag.hoveredEnemyEl = hitEntry ? hitEntry.el : null;
      if (activeDrag.hoveredEnemyEl) activeDrag.hoveredEnemyEl.classList.add('drop-hover');

      const targetEnemy = (hitIdx >= 0) ? G.combat.enemies[hitIdx] : null;
      const bodyEl = ghost.querySelector('.card-body-text') || ghost.querySelector('.card-body-box');
      if (bodyEl) {
        bodyEl.innerHTML = formatCardDescDynamic(activeDrag.card, targetEnemy, true);
        queueCardTextFit(ghost);
      }
    }
    drawTargetingArrow(activeDrag.anchorX, activeDrag.anchorY - 18, curX, curY, hitIdx >= 0);
  } else {
    const touchLift = pointerType === 'touch' ? Math.min(28, gh * 0.15) : 0;
    const inZone = isInsideCardDropZone(dropRect, curX, curY);
    const sc = inZone ? 1.08 : 0.96;
    const tx = curX - (gw * sc) / 2;
    const ty = curY - (gh * sc) / 2 - touchLift;
    ghost.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${sc})`;
    if (inZone !== activeDrag.prevInZone) {
      activeDrag.prevInZone = inZone;
      if (dropZoneEl) dropZoneEl.classList.toggle('hot', inZone);
    }
  }

  const overHero = (hitIdx < 0) && !!heroRect && (curX >= heroRect.left && curX <= heroRect.right && curY >= heroRect.top && curY <= heroRect.bottom);
  if (overHero !== activeDrag.hoveredHero) {
    activeDrag.hoveredHero = overHero;
    if (heroEl) heroEl.classList.toggle('hero-drop-hover', overHero);
    if (overHero) showHeroHoverInfo(heroEl, true);
    else hideInfoPopup();
  }
}

function updateCardDrag(e) {
  if (!activeDrag || activeDrag.pointerId !== e.pointerId) return;
  activeDrag.curX = e.clientX;
  activeDrag.curY = e.clientY;
  activeDrag.pointerType = e.pointerType || 'mouse';
  if (!activeDrag.rafId) {
    activeDrag.rafId = requestAnimationFrame(flushCardDragFrame);
  }
}

function cancelDragOnRightClick(e) {
  if (activeDrag) { e.preventDefault(); cancelCardDrag(); }
}

function cancelCardDrag(event) {
  if (!activeDrag || (event?.type === 'pointercancel' && event.pointerId !== activeDrag.pointerId)) return;
  if (activeDrag.rafId) cancelAnimationFrame(activeDrag.rafId);
  activeDrag.cardEl.classList.remove('dragging-source');
  document.getElementById('hand-fan').classList.remove('is-dragging');
  document.getElementById('drag-ghost-wrap').innerHTML = '';
  clearDragArrowSVG();
  const zone = activeDrag.dropZoneEl;
  zone.classList.remove('show', 'hot', 'card-drop', 'touch-drop');
  zone.style.removeProperty('bottom');
  if (activeDrag.hoveredEnemyEl) activeDrag.hoveredEnemyEl.classList.remove('drop-hover');
  const heroEl = activeDrag.heroEl || document.getElementById('hero-unit');
  if (heroEl) heroEl.classList.remove('hero-drop-hover');
  hideInfoPopup();
  window.removeEventListener('pointermove', updateCardDrag);
  window.removeEventListener('pointerup', finishCardDrag, true);
  window.removeEventListener('pointercancel', cancelCardDrag);
  window.removeEventListener('contextmenu', cancelDragOnRightClick);
  activeDrag = null;
}

function finishCardDrag(e) {
  if (!activeDrag || activeDrag.pointerId !== e.pointerId) return;
  const { card, needsTarget, dropRect } = activeDrag;
  const dropX = e.clientX, dropY = e.clientY;
  const handIdx = G?.combat?.hand.findIndex(held => held.uid === card.uid) ?? -1;
  const targetIdx = needsTarget ? findEnemyAtPoint(dropX, dropY) : -1;
  const valid = needsTarget ? targetIdx >= 0 : isInsideCardDropZone(dropRect, dropX, dropY);
  cancelCardDrag();
  if (handIdx >= 0 && valid) playCard(handIdx, targetIdx, dropX, dropY);
}

// ==================== 8. 即時動態數值計算 + 懸停/長按資訊卡 + 攻防動畫 ====================
function calcCardRawDmg(card, target = null) {
  const C = G && G.combat;
  if (!C) return card.damage;
  if (card.special === 'scale_exhaust') return card.damage + C.exhaustPile.length * (card.upgraded ? 5 : 3);
  if (card.special === 'scale_draw_pile') return card.damage + (C.drawPile ? C.drawPile.length : 0);
  if (card.special === 'dmg_eq_blk') return C.block;
  if (card.special === 'tdes_ede_slam') return Math.floor(C.block * 0.75);
  if (card.special === 'aes_4_scale') return card.damage + C.aesSteps.filter(Boolean).length * 3;
  if (card.special === 'des_ambush') return card.damage + ((target && target.vuln > 0) ? 5 : 0);
  if (card.special === 'des_execute') return (target && target.maxHp && target.hp <= target.maxHp / 2) ? card.damage * 2 : card.damage;
  if (card.special === 'des_left_cut' && C.desStance === 'L') return card.damage + 4;
  if (card.special === 'des_marked_cut' && target?.vuln > 0) return card.damage + 2;
  if (card.special === 'des_block_strike') return card.damage + C.block;
  if (card.special === 'des_shift_finisher') return card.damage + C.turnStanceChanges * 3;
  if (card.special === 'des_link_chain' && C.turnStanceChanges >= 2) return card.damage + 2;
  if (card.special === 'tdes_ash_cut') return card.damage + C.turnExhaustCount * 2;
  if (card.special === 'tdes_ash_follow' && C.turnExhaustCount > 0) return card.damage + 2;
  if (card.special === 'aes_burst_strike' && C.aesBurstThisTurn) return card.damage + 2;
  return card.damage;
}

function effectiveAttackDamage(raw, weak, vulnerable, intangible, vulnMult = 1.5) {
  const damage = Math.max(0, Math.floor(raw * (weak > 0 ? 0.75 : 1) * (vulnerable > 0 ? vulnMult : 1)));
  return intangible > 0 ? Math.min(1, damage) : damage;
}

function playerVulnerabilityMultiplier() {
  return G.relics.includes('rel_odd_mushroom') ? 1.25 : 1.5;
}

function playerVulnerabilityDescription(turns) {
  const bonus = (playerVulnerabilityMultiplier() - 1) * 100;
  return `受到的攻擊傷害增加 <span class="hl-b">${bonus}%</span>（剩餘 <span class="hl-b">${turns}</span> 回合）。`;
}

function getEnemyAttackHits(enemy, combat) {
  const { baseDamage, hits } = enemy.intent;
  const dmg = baseDamage + enemy.str;
  const vulnerable = combat.enemyTurnVuln ?? combat.vuln;
  const opening = effectiveAttackDamage(
    isBackAttack(enemy, combat) ? dmg * 1.5 : dmg, enemy.weak, vulnerable, combat.intangible, playerVulnerabilityMultiplier()
  );
  const followup = G.relics.includes('rel_surge_limiter') && opening > 1
    ? Math.max(1, opening - 2)
    : opening;
  return Array.from({ length: hits || 1 }, (_, index) => index === 0 ? opening : followup);
}

function getEnemyAttackStrengthGain(enemy) {
  return (enemy.intent.buffStr || 0) + (enemy.bruteForce || 0);
}

function getFlankPartner(enemy, combat) {
  return enemy.flank ? combat.enemies.find(e => e.hp > 0 && e.flank && e.flank !== enemy.flank) : null;
}

function isBackAttack(enemy, combat) {
  return combat.facingFlank && enemy.hp > 0 && enemy.flank !== combat.facingFlank && !!getFlankPartner(enemy, combat);
}

function faceFlank(combat, enemy) {
  if (enemy?.hp > 0 && getFlankPartner(enemy, combat)) combat.facingFlank = enemy.flank;
}

function formatEnemyAttackHits(hits) {
  const [opening, followup] = hits;
  if (hits.length === 1) return String(opening);
  if (opening === followup) return `${opening}×${hits.length}`;
  return hits.length === 2 ? `${opening}+${followup}` : `${opening}+${followup}×${hits.length - 1}`;
}

function weakEnemyDamageMultiplier(enemy, combat) {
  return enemy?.weak > 0 ? 1 + combat.powerTdesExploitWeakness * 0.5 : 1;
}

function imprintEnemyDamageMultiplier(enemy) {
  return (enemy && enemy.hasImprint && (enemy.imprint || 0) > 0) ? (1 + enemy.imprint * 0.10) : 1;
}

function calcDmg(raw, target) {
  const C = G.combat;
  let d = raw + C.bonusStr;
  if (G.relics.includes('rel_kerck')) d += 2;
  if (G.relics.includes('rel_bloodkey')) d += 3;
  if (G.relics.includes('rel_nonce') && !C.firstAtkDone) d += 5;
  if (G.hero.id === 'DES' && C.desStance === 'L') d += 2;
  d += C.nextAtkBonus;
  if (G.relics.includes('rel_pen_nib') && ((C.atkCounter || 0) % 8 === 7)) d *= 2;
  return effectiveAttackDamage(d * weakEnemyDamageMultiplier(target, C) * imprintEnemyDamageMultiplier(target), C.weak, target?.vuln, target?.intangible);
}

function calcCardBlk(card) {
  const C = G && G.combat;
  if (!C) return card.block;
  let blk = card.block;
  if (card.special === 'aes_matrix_wall') blk += C.aesSteps.filter(Boolean).length * 3;
  if (card.special === 'des_right_wall' && C.desStance === 'R') blk += 4;
  if (card.special === 'des_shift_guard' && C.turnStanceChanges > 0) blk += 3;
  if (card.special === 'tdes_cycle_guard' && C.tdesStage === 2) blk += 4;
  if (card.special === 'tdes_graveguard') blk += C.exhaustPile.length;
  if (card.special === 'tdes_fresh_guard') blk += C.turnExhaustCount * 2;
  if (card.special === 'aes_ready_guard' && C.aesSteps.filter(Boolean).length >= 2) blk += 3;
  const hasChecksum = (card.type === 'skill' && G.relics.includes('rel_checksum') && !C.firstSkillDone);
  if (blk === 0 && !hasChecksum) return 0;
  if (blk > 0) {
    blk += C.dexterity;
    if (G.hero.id === 'DES' && C.desStance === 'R') blk += 2;
  }
  if (hasChecksum) blk += 4;
  if (C.frail > 0) blk = Math.floor(blk * 0.75);
  return Math.max(0, blk);
}

function formatNumSpan(val, base) {
  if (val > base) return `<span class="num-up">${val}</span>`;
  if (val < base) return `<span class="num-down">${val}</span>`;
  return String(val);
}

function strengthDescription(strength) {
  return `每段攻擊傷害${strength < 0 ? '減少' : '增加'} <span class="hl-b">${Math.abs(strength)}</span> 點。`;
}

function formatCardDescDynamic(card, target, liveMode) {
  let text = card.desc;
  if (liveMode && G && G.combat && card.type !== 'status' && card.type !== 'curse') {
    const C = G.combat;
    if (card.special === 'dmg_eq_blk') {
      const fin = calcDmg(C.block, target);
      text += `（目前 ${formatNumSpan(fin, C.block)} 傷害）`;
    } else if (card.special === 'tdes_ede_slam') {
      const raw = Math.floor(C.block * 0.75);
      const simTarget = target ? {
        ...target,
        vuln: (target.vuln || 0) + (target.artifact > 0 ? 0 : card.vuln),
        weak: (target.weak || 0) + (target.artifact > (card.vuln > 0 ? 1 : 0) ? 0 : card.weak)
      } : null;
      const fin = calcDmg(raw, simTarget);
      text += `（目前 ${formatNumSpan(fin, raw)} 傷害）`;
    } else if (card.special === 'tdes_soul_pyre' || card.special === 'tdes_corrupt_strike') {
      const fin = calcDmg(card.damage, target);
      text = text.replace(/(\d+)(\s*點?傷害)/, `${formatNumSpan(fin, card.damage)}$2`);
    } else if (card.hits > 0 && card.damage > 0) {
      const targets = card.aoe ? C.enemies.filter(enemy => enemy.hp > 0) : [];
      const raw = calcCardRawDmg(card, targets[0] || target);
      const damage = targets.length ? targets.map(enemy => calcDmg(raw, enemy)) : [calcDmg(raw, target)];
      const lowest = Math.min(...damage), highest = Math.max(...damage);
      const low = formatNumSpan(lowest, card.damage);
      const preview = lowest === highest ? low : `${low}～${formatNumSpan(highest, card.damage)}`;
      if (['des_left_cut', 'des_marked_cut', 'des_block_strike', 'des_shift_finisher', 'des_link_chain',
        'tdes_ash_cut', 'tdes_ash_follow', 'scale_exhaust', 'aes_burst_strike', 'aes_4_scale'].includes(card.special)) {
        text += `（目前 ${preview} 傷害）`;
      } else {
        text = text.replace(/(\d+)(\s*點?傷害)/, `${preview}$2`);
      }
    }

    if (card.block > 0) {
      const finBlk = calcCardBlk(card);
      if (['des_right_wall', 'des_shift_guard', 'tdes_cycle_guard', 'tdes_graveguard', 'tdes_fresh_guard', 'aes_ready_guard', 'aes_matrix_wall'].includes(card.special)) {
        text += `（目前 ${formatNumSpan(finBlk, card.block)} 格擋）`;
      } else {
        text = text.replace(/(\d+)(\s*點?格擋)/, `${formatNumSpan(finBlk, card.block)}$2`);
      }
    }
  }
  const kws = [];
  if (card.eternal) kws.push('永恆。');
  if (card.ethereal) kws.push('虛無。');
  if (card.exhaust) kws.push('消耗。');
  if (card.innate) kws.push('<span title="每場戰鬥必定在起始手牌">固有（起始手牌）</span>');
  if (card.retain) kws.push('<span title="回合結束時仍留在手牌">保留（留至下回合）</span>');
  if (kws.length > 0) {
    text = text.replace(/(?:<br>\s*|\s)*(?:永恆。|虛無。|消耗。|保留。)+$/g, '').trim();
    text = (text ? text : '') + `<div class="card-kw-line">${kws.join(' ')}</div>`;
  }
  return text;
}

// 敵人特性說明（仿圖1 下方特性卡片）
const ENEMY_TRAIT_INFO = {
  sniff:  { title: '被動監聽', icon: '👁️', desc: '會在攻擊、防禦與施加 <span class="hl-y">虛弱</span> 之間循環，削弱你的攻擊力。' },
  mod:    { title: '主動竄改', icon: '✂️', desc: '會在 <span class="hl-b">棄牌堆</span> 塞入 <span class="hl-r">竄改封包</span> 並施加 <span class="hl-y">脆弱</span>，干擾你的手牌與防禦。' },
  cto:    { title: '統計推演', icon: '🔍', desc: '擅長築起 <span class="hl-y">格擋</span> 並逐步 <span class="hl-y">強化</span> 自身力量。' },
  mite:   { title: '雜訊寄生', icon: '🐛', desc: '會在 <span class="hl-b">抽牌堆</span> 塞入 <span class="hl-r">干擾雜波（虛無）</span> 干擾抽牌節奏，並穿插攻擊與格擋。' },
  leech:  { title: '頻寬吸取', icon: '🦇', desc: '會持續 <span class="hl-y">強化</span> 自身力量並發動愈來愈痛的攻擊，適合優先集火解決。' },
  jam:    { title: '封包阻斷', icon: '⚡', desc: '具備厚重防禦與高傷重擊，並施加 <span class="hl-y">脆弱</span> 削減格擋。' },
  forge:  { title: '偽造連擊', icon: '🎭', desc: '會先 <span class="hl-y">強化</span> 力量再發動 <span class="hl-b">2 連擊</span>，需注意防禦。' },
  cca:    { title: '逆向干擾', icon: '🧪', desc: '會直接往你的 <span class="hl-b">手牌</span> 塞入 <span class="hl-r">竄改封包</span>，並施加 <span class="hl-y">虛弱</span> 與 <span class="hl-y">易傷</span>。' },
  hound:  { title: '高速突襲', icon: '🐺', desc: '擅長 <span class="hl-b">2 連擊</span> 與施加 <span class="hl-y">易傷</span>，隨後發動高傷重擊。' },
  sentry: { title: '厚重鐵壁', icon: '🗿', desc: '擁有高額 <span class="hl-y">格擋</span> 與重擊，會在 <span class="hl-b">抽牌堆</span> 塞入 <span class="hl-r">WEP 雜訊</span> 並施加 <span class="hl-y">脆弱</span>。' },
  wraith:  { title: '時序滲透', icon: '👻', desc: '會施加 <span class="hl-y">虛弱</span>、<span class="hl-y">易傷</span> 和 <span class="hl-y">侵蝕</span>，每次強化再獲得 <span class="hl-b">3 點力量</span>。' },
  golem:   { title: '校驗外殼', icon: '⚙️', desc: '開場自帶 <span class="hl-b">1 層人工製品</span>，能抵禦首次負面狀態，並以厚重格擋與強化壓迫對手。' },
  kpa:     { title: '沉睡獵手・刻印', icon: '💤', desc: '自帶【<span class="hl-r">刻印</span>】：你本回合每打出 1 張牌，其受到的傷害 <span class="hl-b">+10%</span>（回合結束清零）。第 1 回合沉睡，第 2 回合甦醒 <span class="hl-y">+10 力量</span>，第 3 回合起每回合重擊！' },
  hc_pickpocket: { title: '街巷竊賊', icon: '💰', desc: '會偷走你的金幣並架盾，擊殺後可全額奪回失金。' },
  hc_crier:      { title: '流言鼓噪', icon: '📯', desc: '塞入 <span class="hl-r">干擾雜波</span> 與 <span class="hl-y">虛弱</span>，並為全體友軍鼓舞力量。' },
  hc_guard:      { title: '城門戍衛', icon: '🛡️', desc: '攻守均衡的城邦衛兵，先舉盾再連番突刺。' },
  hc_pigeon:     { title: '明文信使', icon: '🕊️', desc: '血量偏低但能打出快速 2 連擊並強化自身力量。' },
  hc_taxman:     { title: '城邦苛稅', icon: '📜', desc: '會施加 <span class="hl-y">脆弱</span> 並將 <span class="hl-r">竄改封包</span> 塞入棄牌堆。' },
  hc_knight:     { title: '明文鋼鎧', icon: '⚔️', desc: '每回合首次受到攻擊時獲得 <span class="hl-b">3</span> 點格擋，擅長重盾反擊。' },
  hc_phisher:    { title: '社交工程', icon: '🎭', desc: '往抽牌堆塞入 <span class="hl-r">竄改封包</span> 並施加虛弱與易傷，接著施展 2 連擊。' },
  hc_alchemist:  { title: '腐蝕試劑', icon: '⚗️', desc: '施加脆弱與侵蝕，並為全體友軍施加 <span class="hl-y">+1 力量</span>。' },
  hc_bell:       { title: '午夜鐘鳴', icon: '🔔', desc: '開場自帶 <span class="hl-b">1 層人工製品</span>，會往手牌塞入干擾雜波並施加虛弱。' },
  hc_thug:       { title: '暗巷突襲', icon: '🏏', desc: '以高速 2 連擊、力量強化與重擊交替壓迫。' },
  hc_sniper:     { title: '高塔狙擊', icon: '🏹', desc: '蓄力瞄準獲得格擋與力量後發動高傷狙擊，並附加 2 層易傷。' },
  hc_carriage:   { title: '重裝押運', icon: '🛞', desc: '厚重格擋與重擊交替，並塞入 <span class="hl-r">WEP 雜訊</span> 與脆弱。' },
  hc_council_tax:    { title: '同盟誓約', icon: '🤝', desc: '市集三議會成員！任一議員倒下時，存活議員立即獲得 <span class="hl-y">+1 力量</span> 與 <span class="hl-b">+6 格擋</span>。' },
  hc_council_judge:  { title: '同盟誓約', icon: '🤝', desc: '市集三議會成員！會替全體議員施加格擋、發動重擊與定罪易傷；同伴倒下時自身強化。' },
  hc_council_herald: { title: '同盟誓約', icon: '🤝', desc: '市集三議會成員！會鼓舞全體力量並塞入干擾雜波；同伴倒下時自身強化。' },
  hc_sentinel:       { title: '鐘擺回響', icon: '🕰️', desc: '每回合結束被動獲得 <span class="hl-y">+1 力量</span>！奇數回合高鳴 3 連擊並獲格擋，若你擊破其格擋可中斷本回合力量成長並施加 <span class="hl-r">1 層易傷</span>！' },
  hc_puppeteer:      { title: '殘絲傀儡', icon: '🧵', desc: '本體生命歸零時，將斷線釋放 <span class="hl-y">2 隻「失控木偶」</span>（登場首回合眩暈），請預留清場手段！' },
  hc_puppet:         { title: '失控木偶', icon: '🪆', desc: '登場首回合眩暈，之後每回合發動攻擊並自增 <span class="hl-y">+1 力量</span>。' },
  hc_boss_inquisitor: { title: '明文天秤', icon: '⚖️', desc: '開場 1 層人工製品。你本回合打出<span class="hl-b">前 4 張牌</span>不受懲罰；第 <span class="hl-y">5 張起</span>每張使其獲 3 格擋。若擊破其格擋將觸發【<span class="hl-r">法典動搖</span>】施加 1 層虛弱（每回合限 1 次）！' },
  hc_boss_automaton:  { title: '過載齒輪', icon: '⚙️', desc: '每回合累積 1 層發條充能；充能滿 3 層時釋放毀滅重擊「<span class="hl-r">鐘塔大崩鳴</span>」，隨後歸零並陷入 <span class="hl-b">2 層易傷</span>！' },
  hc_boss_twin_sun:   { title: '日蝕共鳴', icon: '☀️', desc: '王城雙子星主攻手！與永夜策士並肩作戰，任一方陣亡時存活方將觸發【<span class="hl-y">日蝕覺醒</span>】清除負面並獲 +2 力量與 +14 格擋！' },
  hc_boss_twin_moon:  { title: '日蝕共鳴', icon: '🌙', desc: '王城雙子星策士！開場 1 層人工製品，擅長全體格擋、全體加攻與虛弱脆弱干擾；同伴陣亡時觸發【<span class="hl-y">日蝕覺醒</span>】！' },
  cpa:     { title: '雙體神諭', icon: '📡', desc: '成對登場的精英魔像！甲乙兩體每回合維持 <span class="hl-y">不同意圖</span> 交錯夾擊，會往 <span class="hl-b">手牌</span> 塞入 <span class="hl-r">竄改封包</span> 並施加 <span class="hl-y">脆弱</span>，優先擊破其中一體或善用群傷可大幅降低壓力。' },
  nemesis:    { title: '相位虛影', icon: '👻', desc: '強悍精英！每 3 回合進入一次 <span class="hl-b">無實體</span> 狀態（受到所有傷害降為 <span class="hl-b">1</span>），請把握實體回合輸出！' },
  lee_left:   { title: '終焉左翼', icon: '🤚', desc: '會替右側同伴施加格擋、施放重擊並塞入 <span class="hl-r">干擾雜波</span> 與 <span class="hl-y">虛弱</span>；兩手皆在場時，從背後發動的攻擊傷害 <span class="hl-r">+50%</span>。' },
  lee_right:  { title: '終焉右翼', icon: '✋', desc: '擅長高速 <span class="hl-b">2 連擊</span> 並持續強化力量；對單體目標出牌或投擲藥水可切換角色朝向，避免背後受擊！' },
  boss:       { title: '暴力破解', icon: '🖥️', desc: '首回合對自己啟動暴力破解並獲得力量，之後每次重擊後也獲得力量。自戰鬥開始累計受到足夠生命傷害時清空力量並眩暈一回合。' },
  boss_mitm:  { title: '中間人攔截', icon: '🎭', desc: '開場自帶 1 層人工製品。循環重擊、封包劫持、二連擊，並在偶數回合獲得無實體。' },
  boss_ddos:  { title: '洪流彈幕', icon: '🌩️', desc: '核心協議隨回合增強。生命歸零後，在第二個敵方回合自爆。' },
  final_boss: { title: '終焉「CodeName:Lee」', icon: '👑', desc: '終焉的最終首領。具備 <span class="hl-b">終焉鎖界</span>（每回合最多承受最大生命五分之一的生命傷害，無條件捨去）；第 1 回合將施放專屬技「<span class="hl-y">你才是挑戰者</span>」，往棄牌堆塞入所有狀態牌並施加 99 層虛弱與 99 層易傷！' }
};

function positionInfoPopup(anchorRect) {
  const pop = document.getElementById('sts-info-popup');
  pop.classList.add('show');
  const pw = 276;
  const ph = pop.offsetHeight || 180;
  let left = anchorRect.right + 14;
  if (left + pw > window.innerWidth - 12) {
    left = anchorRect.left - pw - 14;
  }
  if (left < 10) left = 10;
  let top = Math.max(56, Math.min(anchorRect.top - 10, window.innerHeight - ph - 20));
  pop.style.left = left + 'px';
  pop.style.top = top + 'px';
}

function hideInfoPopup() {
  const pop = document.getElementById('sts-info-popup');
  if (pop) pop.classList.remove('show');
}

function showHeroHoverInfo(heroEl, allowDuringDrag = false) {
  if (!G || !G.combat || !heroEl) return;
  if (activeDrag && !allowDuringDrag) return;
  const C = G.combat;
  const cards = [];

  let mechDesc = '';
  let mechIcon = '⚔️';
  if (G.hero.id === 'DES') {
    const cur = C.desStance === 'L' ? 'L 態（攻擊 +2）' : 'R 態（格擋 +2）';
    mechDesc = `生命 <span class="hl-b">${G.hp}/${G.maxHp}</span>${C.block > 0 ? ` ｜ 格擋 <span class="hl-b">${C.block}</span>` : ''}<br>目前姿態：<span class="hl-y">${cur}</span><br>攻擊牌自動切 R 態、技能牌自動切 L 態。`;
  } else if (G.hero.id === '3DES') {
    mechIcon = '🛡️';
    const stageLbl = ['E① 態（攻+2）', 'D 態（盾+2）', 'E② 態（攻+2）'][C.tdesStage] || 'E① 態';
    mechDesc = GAME_DATA.relics.rel_ede.desc + ' 已打出 ' + C.tdesPlayed + ' 張牌。';
  } else {
    mechIcon = '💠';
    const lit = C.aesSteps.filter(Boolean).length;
    const total = C.isFinalAes ? 3 : 4;
    mechDesc = `生命 <span class="hl-b">${G.hp}/${G.maxHp}</span>${C.block > 0 ? ` ｜ 格擋 <span class="hl-b">${C.block}</span>` : ''}<br>矩陣進度：<span class="hl-y">${lit}/${total}</span> 步驟已點亮<br>集齊所有步驟觸發全體 AES 爆發！`;
  }
  cards.push({ title: `${G.hero.name}`, icon: mechIcon, body: mechDesc });

  if (C.vuln > 0) cards.push({ title: '易傷', icon: '💥', body: playerVulnerabilityDescription(C.vuln) });
  if (C.weak > 0) cards.push({ title: '虛弱', icon: '🌀', body: `造成的攻擊傷害減少 <span class="hl-b">25%</span>（剩餘 <span class="hl-b">${C.weak}</span> 回合）。` });
  if (C.frail > 0) cards.push({ title: '脆弱', icon: '💔', body: `從卡牌獲得的格擋減少 <span class="hl-b">25%</span>（剩餘 <span class="hl-b">${C.frail}</span> 回合）。` });
  if (C.bonusStr) cards.push({ title: '力量', icon: '💪', body: strengthDescription(C.bonusStr) });
  if (C.nextAtkBonus > 0) cards.push({ title: '蓄力增傷', icon: '⚡', body: `下一張攻擊牌傷害額外 <span class="hl-b">+${C.nextAtkBonus}</span>。` });
  if (C.intangible > 0) cards.push({ title: '無實體', icon: '👻', body: `當前回合受到的所有傷害均降為 <span class="hl-b">1</span>（剩餘 <span class="hl-b">${C.intangible}</span> 回合，回合結束減少 1 層）。` });
  if (C.artifact > 0) cards.push({ title: '人工製品', icon: '⚙️', body: `可抵禦接下來 <span class="hl-b">${C.artifact}</span> 次負面狀態（虛弱／易傷／脆弱／侵蝕）。` });
  if (C.dexterity > 0) cards.push({ title: '敏捷', icon: '🛡️', body: `卡牌的格擋增加 <span class="hl-b">${C.dexterity}</span> 點。` });
  if (C.poison > 0) cards.push({ title: '侵蝕', icon: '🧪', body: `回合開始時受到 <span class="hl-b">${C.poison}</span> 點穿透傷害，隨後減少 1 層。` });
  if (C.powerRetain > 0) cards.push({ title: '固守壁壘', icon: '🔒', body: `回合結束時最多保留 <span class="hl-b">${C.powerRetain * 12}</span> 點格擋。` });
  if (C.powerDesParity > 0) cards.push({ title: '終輪護陣', icon: '🔒', body: `每回合最多保留 <span class="hl-b">${C.powerDesParity * 16}</span> 點格擋，第 2 次換位獲得 <span class="hl-b">${C.powerDesParity * 7}</span> 點格擋。` });
  if (C.powerDesBlade > 0) cards.push({ title: '劍聖架勢', icon: '⚔️', body: `每回合開始時獲得 ${C.powerDesBlade} 點力量，並切至 L 態。` });
  if (C.powerDesExhaust > 0) cards.push({ title: '校驗巡防', icon: '🛡️', body: `每回合前兩次消耗各獲 ${C.powerDesExhaust * 3} 點格擋，並抽 ${C.powerDesExhaust} 張牌。` });
  if (C.powerDesFlow > 0) cards.push({ title: '流轉架勢', icon: '⚡', body: `每回合首次換位時，抽 <span class="hl-b">${C.powerDesFlow}</span> 張牌。` });
  if (C.powerDesMirror > 0) cards.push({ title: '雙態過載', icon: '🔥', body: `每次切換姿態獲 <span class="hl-b">${C.powerDesMirror * 2}</span> 盾並隨機打 <span class="hl-b">${C.powerDesMirror}×2</span> 傷。` });
  if (C.powerDesOverload) cards.push({ title: '超負荷', icon: '⚡', body: `每對敵人施加易傷時，抽 ${C.powerDesOverload} 張牌並獲得 ${C.powerDesOverloadBlock} 點格擋。` });
  if (C.powerTdesExploitWeakness > 0) cards.push({ title: '趁勢欺人', icon: '✦', body: `虛弱的敵人受到的傷害增加 ${C.powerTdesExploitWeakness * 50}%。` });
  if (C.powerTdesEternal > 0) cards.push({ title: '不滅核心', icon: '💜', body: `每打出 1 張牌，獲得 <span class="hl-b">${C.powerTdesEternal}</span> 點格擋。` });
  if (C.powerTdesVoid > 0) cards.push({ title: '虛無共鳴', icon: '✨', body: `消耗牌時獲 <span class="hl-b">${C.powerTdesVoid}</span> 盾並打 <span class="hl-b">${C.powerTdesVoid}</span> 傷。` });
  if (C.powerTdesDraw > 0) cards.push({ title: '灰燼汲取', icon: '🃏', body: `每回合前兩張牌被消耗時，各額外抽 <span class="hl-b">${C.powerTdesDraw}</span> 張牌。` });
  if (C.powerTdesGate > 0) cards.push({ title: '三重鑄門', icon: '🚪', body: `處於 D 態開始回合時，獲得 <span class="hl-b">${C.powerTdesGate * 5}</span> 點格擋並多抽 <span class="hl-b">${C.powerTdesGate}</span> 張牌。` });
  if (C.powerAes > 0) cards.push({ title: '矩陣增幅', icon: '💠', body: `AES 爆發傷害額外 <span class="hl-b">+${C.powerAes}</span>。` });
  if (C.powerAesMana > 0) cards.push({ title: '魔力回流', icon: '💠', body: `AES 爆發額外獲 <span class="hl-b">+${C.powerAesMana}</span> 能量。` });
  if (C.powerAesArch > 0) cards.push({ title: '矩陣主宰', icon: '🌟', body: `每回合開始點亮 <span class="hl-b">${C.powerAesArch}</span> 步驟並獲 <span class="hl-b">${C.powerAesArch * 3}</span> 盾。` });
  if (C.powerAesInverse > 0) cards.push({ title: '逆矩陣封存', icon: '🔷', body: `每回合首次點亮新的矩陣步驟時，獲得 <span class="hl-b">${C.powerAesInverse}</span> 點格擋。` });

  const pop = document.getElementById('sts-info-popup');
  pop.innerHTML = cards.slice(0, 6).map(c => `
    <div class="sts-tip-card">
      <div class="sts-tip-title"><span>${c.title}</span><span>${c.icon}</span></div>
      <div class="sts-tip-body">${c.body}</div>
    </div>`).join('');
  positionInfoPopup(heroEl.getBoundingClientRect());
}

function showEnemyHoverInfo(e, unitEl) {
  if (activeDrag || !G || !G.combat || (e.hp <= 0 && !e.coreBurstTurn)) return;
  const C = G.combat;
  const it = e.intent;
  const cards = [];

  // 卡片 1：意圖卡 (完全仿圖1 上方卡片)
  if (it.cat === 'attack') {
    const dmgText = `<span class="hl-b">${formatEnemyAttackHits(getEnemyAttackHits(e, C))}</span>`;
    const strengthGain = getEnemyAttackStrengthGain(e);
    const extras = [];
    if (it.poodleRoar) extras.push('同時【低吼】施加 1 層虛弱與 1 層脆弱（僅首回合一次）');
    if (it.blk > 0) extras.push(`獲得 ${it.blk} 點格擋`);
    if (strengthGain) extras.push(`攻擊後獲得 ${strengthGain} 點力量`);
    if (it.allAllyStr) extras.push(`使全體敵人力量 +${it.allAllyStr}`);
    if (it.automatonDischarge) extras.push('釋放後充能歸零並自陷 2 層易傷');
    cards.push({
      title: it.skillName || (it.nuke ? '毀滅攻勢' : '攻勢'),
      icon: it.icon,
      body: `這名敵人將要 <span class="hl-y">攻擊</span> 造成 ${dmgText} 點傷害${extras.length ? `，並${extras.join('、')}` : ''}。`
    });
  } else if (it.cat === 'sleep') {
    cards.push({ title: '沉睡', icon: '💤', body: it.tip || '正在沉睡，本回合什麼也不做。' });
  } else if (it.cat === 'defend') {
    cards.push({
      title: '防禦',
      icon: '🛡️',
      body: it.allAllyBlock
        ? `使全體存活友軍獲得 <span class="hl-b">${it.allAllyBlock}</span> 點格擋。`
        : (it.tip || `獲得 <span class="hl-b">${it.blk}</span> 點格擋${it.allyBlock && getFlankPartner(e, C) ? `，並給同伴 <span class="hl-b">${it.allyBlock}</span> 點格擋` : ''}。`)
    });
  } else if (it.cat === 'core_burst' || it.coreInitial || (it.cat === 'buff' && it.skillName === '終焉覺醒')) {
    cards.push({ title: it.skillName, icon: it.icon, body: it.tip });
  } else if (it.cat === 'buff') {
    const detail = it.allAllyStr
      ? `使全體存活友軍力量 <span class="hl-b">+${it.allAllyStr}</span>`
      : (it.buffIntangible > 0
          ? `進入 <span class="hl-b">無實體</span> 狀態 ${it.buffIntangible} 回合（受到的所有傷害降為 1）`
          : `強化自身力量 <span class="hl-b">+${it.bruteForce || it.buffStr}</span>`);
    const block = it.blk > 0 ? `並獲得 <span class="hl-b">${it.blk}</span> 點格擋` : '';
    cards.push({ title: it.skillName || '強化', icon: it.icon, body: `這名敵人將要 <span class="hl-y">強化</span>：${detail}${block}` });
  } else if (it.cat === 'stun') {
    cards.push({ title: it.label, icon: it.icon, body: it.tip });
  } else {
    cards.push({ title: it.skillName ? `負面干擾 · ${it.skillName}` : '負面干擾', icon: '☣️', body: `這名敵人將要 <span class="hl-y">${it.tip}</span>` });
  }

  if (it.gainIntangible) cards.push({ title: '無實體 +1', icon: '👻', body: '此行動同時獲得 1 層無實體。' });
  if (it.coreGrowth) cards.push({ title: '核心協議', icon: '🌩️', body: `這次行動使核心協議 +${it.coreGrowth}。` });

  // 卡片 2：敵人特性卡 (仿圖1 下方卡片)
  const tr = ENEMY_TRAIT_INFO[e.behavior];
  if (tr) cards.push({ title: `${e.name} · ${tr.title}`, icon: tr.icon, body: tr.desc });

  // 卡片 3+：敵人目前身上的狀態效果
  if (e.hasImprint) cards.push({ title: `刻印 (+${(e.imprint || 0) * 10}%)`, icon: '🎯', body: `你本回合每打出 1 張牌，此敵人受到的傷害增加 <span class="hl-b">10%</span>（目前 <span class="hl-r">+${(e.imprint || 0) * 10}%</span>，回合結束後清零）。` });
  if (e.behavior === 'hc_boss_inquisitor') {
    cards.push({ title: `明文天秤 (${Math.min(4, C.playedThisTurn)}/4)`, icon: '⚖️', body: '本回合前 <span class="hl-b">4</span> 張牌不受限制；第 <span class="hl-y">5</span> 張起每打 1 張牌，審判官獲得 <span class="hl-b">3</span> 點格擋。擊破審判官格擋可觸發【法典動搖】施加 <span class="hl-r">1 層虛弱</span>（每回合限 1 次）。' });
  }
  if (typeof e.clockCharge === 'number') cards.push({ title: `發條充能 (${e.clockCharge}/3)`, icon: '⚙️', body: `充能達到 <span class="hl-b">3/3</span> 時，下回合必釋放毀滅重擊「鐘塔大崩鳴」，隨後歸零並自陷 2 層易傷。` });
  if (e.intangible > 0) cards.push({ title: '無實體', icon: '👻', body: `當前回合受到的所有傷害均降為 <span class="hl-b">1</span>（剩餘 <span class="hl-b">${e.intangible}</span> 回合，回合結束減少 1 層）。` });
  if (e.artifact > 0) cards.push({ title: '人工製品', icon: '⚙️', body: `可抵禦接下來 <span class="hl-b">${e.artifact}</span> 次負面狀態。` });
  if (e.vuln > 0) cards.push({ title: '易傷', icon: '💥', body: `受到的攻擊傷害增加 <span class="hl-b">50%</span>（剩餘 <span class="hl-b">${e.vuln}</span> 回合）。` });
  if (e.poison > 0) cards.push({ title: '侵蝕', icon: '🧪', body: `行動前受到 <span class="hl-b">${e.poison}</span> 點穿透傷害，隨後減少 1 層。` });
  if (e.weak > 0) cards.push({ title: '虛弱', icon: '🌀', body: `造成的攻擊傷害減少 <span class="hl-b">25%</span>（剩餘 <span class="hl-b">${e.weak}</span> 回合）。` });
  if (e.invincibleCap > 0) cards.push({ title: '終焉鎖界', icon: '🛡️', body: `每回合最多承受 <span class="hl-b">${e.invincibleCap}</span> 點生命傷害（本回合尚可承受 <span class="hl-y">${Math.max(0, e.invincibleLeft)}</span> 點）。` });
  if (e.str) cards.push({ title: '力量', icon: '💪', body: strengthDescription(e.str) });

  const pop = document.getElementById('sts-info-popup');
  pop.innerHTML = cards.map(c => `
    <div class="sts-tip-card">
      <div class="sts-tip-title"><span>${c.title}</span><span>${c.icon}</span></div>
      <div class="sts-tip-body">${c.body}</div>
    </div>`).join('');
  positionInfoPopup(unitEl.getBoundingClientRect());
}

// 狀態 / 減益 / 能力圖示 SVG（原版尖塔風格，無文字僅圖示＋角標數字）
function getStatusIconSVG(key) {
  const icons = {
    core_protocol: `<circle cx="12" cy="12" r="9" fill="#183249" stroke="#7dd3fc" stroke-width="1.8"/><path d="m13 5-5 8h5l-2 6 6-8h-5z" fill="#fde68a"/>`,
    pugnacious: `<path d="M6 17c0-4 3-6 6-6s6 2 6 6c0 4-4 4-6 2-2 2-6 2-6-2Z" fill="#fbbf24"/><g fill="#fde68a"><circle cx="4.5" cy="10" r="2.3"/><circle cx="9.5" cy="6" r="2.4"/><circle cx="14.5" cy="6" r="2.4"/><circle cx="19.5" cy="10" r="2.3"/></g>`,
    exploit_weakness: `<path d="M12 2 14 8 20 10 14 13 12 21 9 14 3 12 9 9Z" fill="#b184f4" stroke="#f1d0fe" stroke-width="1.5"/><path d="m18 3 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z" fill="#ffe2a2"/>`,
    draw_locked: `<rect x="5" y="2.5" width="14" height="19" rx="2" fill="#334155" stroke="#e2e8f0" stroke-width="1.6"/><path d="m7 7 10 10m0-10L7 17" stroke="#ff555e" stroke-width="3.2" stroke-linecap="round"/>`,
    overload: `<path d="m13 2-8 11h6l-1 9 9-12h-7z" fill="#fbbf24" stroke="#fef3c7" stroke-width="1.4"/>`,
    back_attack: `<path d="M3 8 H19 M15 4 L19 8 L15 12 M21 16 H5 M9 12 L5 16 L9 20" fill="none" stroke="#ffb8ba" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
    block: `<path d="M12 2.5 L20 5.5 V12.5 C20 17 16.2 20.4 12 22 C7.8 20.4 4 17 4 12.5 V5.5 Z" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="1.6"/><path d="M12 4.5 V19.8" stroke="#7dd3fc" stroke-width="1.2" opacity="0.65"/>`,
    vuln: `<path d="M12 2.5 L20.5 6 V12.5 C20.5 17.2 16.5 20.5 12 22 C7.5 20.5 3.5 17.2 3.5 12.5 V6 Z" fill="#ea580c" stroke="#fed7aa" stroke-width="1.5"/><path d="M13.5 4.2 L9.5 11.2 L13.8 11.6 L10.2 19.6" fill="none" stroke="#fef08a" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`,
    weak: `<path d="M6 18 L17.5 6.5 M14 5.5 L18.5 10 M5 15 L9 19" stroke="#d8b4fe" stroke-width="2.2" stroke-linecap="round"/><path d="M10.5 10.5 L13.5 13.5" stroke="#1e1033" stroke-width="2.5"/><path d="M15.5 14 V20 M13 17.5 L15.5 20.3 L18 17.5" fill="none" stroke="#f0abfc" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
    poison: `<path d="M12 2.5 C9 7 5 10.2 5 15 A7 7 0 0 0 19 15 C19 10.2 15 7 12 2.5 Z" fill="#166534" stroke="#86efac" stroke-width="1.8"/><path d="M8.5 15 Q8.6 18 11.4 18.6" fill="none" stroke="#dcfce7" stroke-width="1.6"/>`,
    frail: `<path d="M4.2 5.5 L10.6 3.5 L9.8 11.2 L11.5 14 L9.2 20.6 C6.1 19 4.2 16 4.2 12.4 Z" fill="#06b6d4" stroke="#cffafe" stroke-width="1.3"/><path d="M19.8 5.5 L13.4 3.5 L14.2 10.8 L12.4 14.2 L14.8 20.6 C17.9 19 19.8 16 19.8 12.4 Z" fill="#0891b2" stroke="#cffafe" stroke-width="1.3"/>`,
    str: `<path d="M12 3 L19 10.5 H14.8 V20.5 H9.2 V10.5 H5 Z" fill="#f97316" stroke="#fef08a" stroke-width="1.5" stroke-linejoin="round"/>`,
    crack: `<rect x="5" y="11" width="14" height="10" rx="2.5" fill="#dc2626" stroke="#fecaca" stroke-width="1.5"/><path d="M8.5 11 V7.5 A3.5 3.5 0 0 1 15.5 6.5" fill="none" stroke="#fca5a5" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="15.8" r="1.7" fill="#fef08a"/>`,
    next_atk: `<path d="M13.5 2.5 L5.5 13 H11.5 L10 21.5 L18.5 10.8 H12.5 Z" fill="#facc15" stroke="#fef9c3" stroke-width="1.3" stroke-linejoin="round"/>`,
    artifact: `<circle cx="12" cy="12" r="6.8" fill="#b45309" stroke="#fde047" stroke-width="1.8"/><circle cx="12" cy="12" r="2.8" fill="#fef08a"/><path d="M12 2.2 V4.6 M12 19.4 V21.8 M2.2 12 H4.6 M19.4 12 H21.8 M5 5 L6.8 6.8 M17.2 17.2 L19 19 M19 5 L17.2 6.8 M6.8 17.2 L5 19" stroke="#fde047" stroke-width="1.8" stroke-linecap="round"/>`,
    intangible: `<path d="M6.2 20.5 V11.5 C6.2 6.8 8.7 4 12 4 C15.3 4 17.8 6.8 17.8 11.5 V20.5 L15.2 18.2 L12 20.8 L8.8 18.2 Z" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5" stroke-linejoin="round"/><circle cx="9.8" cy="11.2" r="1.6" fill="#0f172a"/><circle cx="14.2" cy="11.2" r="1.6" fill="#0f172a"/><circle cx="9.8" cy="11.2" r="0.65" fill="#38bdf8"/><circle cx="14.2" cy="11.2" r="0.65" fill="#38bdf8"/>`,
    power_blk: `<path d="M12 2.8 L19.5 5.8 V12.5 C19.5 16.8 16 20 12 21.5 C8 20 4.5 16.8 4.5 12.5 V5.8 Z" fill="#1d4ed8" stroke="#93c5fd" stroke-width="1.6"/><circle cx="12" cy="12" r="3.4" fill="none" stroke="#e0f2fe" stroke-width="1.6"/>`,
    power_retain: `<path d="M12 2.5 L19.5 5.5 V12.5 C19.5 16.8 16 20.2 12 21.8 C8 20.2 4.5 16.8 4.5 12.5 V5.5 Z" fill="#a16207" stroke="#fde047" stroke-width="1.5"/><rect x="8.8" y="11" width="6.4" height="5.2" rx="1" fill="#fef08a"/><path d="M10 11 V9.2 A2 2 0 0 1 14 9.2 V11" fill="none" stroke="#fef08a" stroke-width="1.5"/>`,
    power_aes: `<polygon points="12,2.5 21.5,12 12,21.5 2.5,12" fill="#0284c7" stroke="#bae6fd" stroke-width="1.6"/><polygon points="12,6.8 17.2,12 12,17.2 6.8,12" fill="#7dd3fc"/>`,
    power_mirror: `<circle cx="9.2" cy="12" r="5.2" fill="#f59e0b" stroke="#fef3c7" stroke-width="1.4"/><circle cx="14.8" cy="12" r="5.2" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="1.4" opacity="0.9"/>`,
    power_flow: `<path d="M5 9.5 A7.5 7.5 0 0 1 18.5 7.5" fill="none" stroke="#fbbf24" stroke-width="2.1" stroke-linecap="round"/><path d="M15.5 4.8 L19.2 7.8 L15.5 10.2" fill="none" stroke="#fef08a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M19 14.5 A7.5 7.5 0 0 1 5.5 16.5" fill="none" stroke="#38bdf8" stroke-width="2.1" stroke-linecap="round"/><path d="M8.5 19.2 L4.8 16.2 L8.5 13.8" fill="none" stroke="#bae6fd" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
    power_blade: `<path d="M5 19 L18.5 5.5 M19 19 L5.5 5.5" stroke="#fbbf24" stroke-width="2.3" stroke-linecap="round"/><path d="M4.5 15 L9 19.5 M19.5 15 L15 19.5" stroke="#fef08a" stroke-width="2" stroke-linecap="round"/>`,
    power_eternal: `<path d="M12 20.5 C12 20.5 4 15.2 4 9.2 A4.5 4.5 0 0 1 12 6.6 A4.5 4.5 0 0 1 20 9.2 C20 15.2 12 20.5 12 20.5 Z" fill="#9333ea" stroke="#f5d0fe" stroke-width="1.5"/>`,
    power_void: `<path d="M12 2.5 L14.6 9.4 L21.5 12 L14.6 14.6 L12 21.5 L9.4 14.6 L2.5 12 L9.4 9.4 Z" fill="#c084fc" stroke="#fae8ff" stroke-width="1.3"/>`,
    power_draw: `<rect x="4.5" y="6" width="9.5" height="13" rx="1.6" fill="#7e22ce" stroke="#e9d5ff" stroke-width="1.3" transform="rotate(-10 9 12)"/><rect x="10" y="5" width="9.5" height="13" rx="1.6" fill="#a855f7" stroke="#fae8ff" stroke-width="1.4" transform="rotate(8 14 12)"/>`,
    power_mana: `<path d="M12 2.8 C12 2.8 18.8 10.6 18.8 14.8 A6.8 6.8 0 0 1 5.2 14.8 C5.2 10.6 12 2.8 12 2.8 Z" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="1.5"/><circle cx="10.2" cy="14.5" r="1.8" fill="#bae6fd"/>`,
    power_arch: `<rect x="4" y="4" width="6.8" height="6.8" rx="1.4" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.2"/><rect x="13.2" y="4" width="6.8" height="6.8" rx="1.4" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="1.2"/><rect x="4" y="13.2" width="6.8" height="6.8" rx="1.4" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="1.2"/><rect x="13.2" y="13.2" width="6.8" height="6.8" rx="1.4" fill="#7dd3fc" stroke="#e0f2fe" stroke-width="1.2"/>`,
    invincible: `<polygon points="12,2.2 20.5,6.8 20.5,16.8 12,21.8 3.5,16.8 3.5,6.8" fill="#7c2d12" stroke="#f0d788" stroke-width="1.6"/><path d="M12 6.2 L16.2 8.8 V14.2 L12 17 L7.8 14.2 V8.8 Z" fill="#d97706" stroke="#fef3c7" stroke-width="1.2"/>`,
    imprint: `<circle cx="12" cy="12" r="8.2" fill="#4c0519" stroke="#fb7185" stroke-width="1.7"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="#fde047" stroke-width="1.6"/><circle cx="12" cy="12" r="1.7" fill="#fef08a"/><path d="M12 1.8 V5.6 M12 18.4 V22.2 M1.8 12 H5.6 M18.4 12 H22.2" stroke="#fda4af" stroke-width="1.7" stroke-linecap="round"/>`,
    hc_armor: `<path d="M12 2.4 L19.8 5.6 V12.4 C19.8 17 16.2 20.4 12 22 C7.8 20.4 4.2 17 4.2 12.4 V5.6 Z" fill="#475569" stroke="#fde68a" stroke-width="1.7"/><path d="M12 5 V19 M6.5 10.2 H17.5" stroke="#e2e8f0" stroke-width="1.6" stroke-linecap="round"/>`,
    stolen: `<circle cx="12" cy="13.5" r="7" fill="#b45309" stroke="#fde047" stroke-width="1.6"/><path d="M8.5 6.8 L10.4 4 H13.6 L15.5 6.8 Z" fill="#d97706" stroke="#fef08a" stroke-width="1.2"/><text x="12" y="16.8" text-anchor="middle" font-size="9.5" font-weight="900" fill="#fef08a">$</text>`,
    council: `<path d="M3.5 17.5 L5.5 7.5 L9.5 12 L12 5.5 L14.5 12 L18.5 7.5 L20.5 17.5 Z" fill="#d97706" stroke="#fef08a" stroke-width="1.5" stroke-linejoin="round"/><rect x="4.5" y="17.5" width="15" height="2.8" rx="1" fill="#fde047"/>`,
    pendulum: `<path d="M12 3.5 C8.2 3.5 6.2 6.8 6.2 11.4 L4.5 16.5 H19.5 L17.8 11.4 C17.8 6.8 15.8 3.5 12 3.5 Z" fill="#ca8a04" stroke="#fef08a" stroke-width="1.5" stroke-linejoin="round"/><circle cx="12" cy="19" r="2.2" fill="#fde047"/>`,
    puppet_split: `<path d="M4.5 5.5 H19.5 M12 3 V8.5" stroke="#fde68a" stroke-width="2" stroke-linecap="round"/><path d="M6.5 6 L8 18.5 M17.5 6 L16 18.5 M12 8.5 L12 16" stroke="#c084fc" stroke-width="1.4" stroke-dasharray="2 1.5"/><circle cx="8" cy="19" r="2.3" fill="#e879f9"/><circle cx="16" cy="19" r="2.3" fill="#e879f9"/>`,
    inquisitor: `<path d="M12 3.5 V19.5 M7.5 19.5 H16.5 M4.5 7.5 H19.5" stroke="#fde047" stroke-width="1.8" stroke-linecap="round"/><path d="M4.5 7.5 L2.5 13.5 H6.5 Z M19.5 7.5 L17.5 13.5 H21.5 Z" fill="#f59e0b" stroke="#fef3c7" stroke-width="1.1" stroke-linejoin="round"/>`,
    clock_charge: `<circle cx="12" cy="12" r="8.4" fill="#1e293b" stroke="#38bdf8" stroke-width="1.8"/><path d="M12 6.2 V12 L16.2 14.4" fill="none" stroke="#fde047" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="1.4" fill="#7dd3fc"/>`,
    eclipse: `<circle cx="10.2" cy="12" r="6.8" fill="#f59e0b" stroke="#fef08a" stroke-width="1.4"/><path d="M14.2 5.4 A6.8 6.8 0 1 1 14.2 18.6 A5.2 5.2 0 1 0 14.2 5.4 Z" fill="#a78bfa" stroke="#ede9fe" stroke-width="1.2"/>`
  };
  return `<svg class="sb-svg" viewBox="0 0 24 24" aria-hidden="true">${icons[key] || icons.artifact}</svg>`;
}

// 狀態圖示懸停 / 長按說明（支援滑鼠懸停與觸控長按）
let statusHoldTimer = null;
function createStatusBadge(cls, iconKey, countText, title, icon, descHtml) {
  const sp = document.createElement('span');
  sp.className = `mini-badge ${cls}`;
  sp.setAttribute('aria-label', `${title}${countText ? ' ' + countText : ''}`);
  sp.innerHTML = `${getStatusIconSVG(iconKey)}${countText !== '' && countText !== null && countText !== undefined ? `<span class="sb-num">${countText}</span>` : ''}`;
  const showTip = () => {
    if (activeDrag) return;
    const pop = document.getElementById('sts-info-popup');
    pop.innerHTML = `
      <div class="sts-tip-card">
        <div class="sts-tip-title"><span>${title}</span><span>${icon}</span></div>
        <div class="sts-tip-body">${descHtml}</div>
      </div>`;
    positionInfoPopup(sp.getBoundingClientRect());
  };
  const stopHold = () => {
    if (statusHoldTimer) { clearTimeout(statusHoldTimer); statusHoldTimer = null; }
    hideInfoPopup();
  };
  sp.addEventListener('mouseenter', ev => { ev.stopPropagation(); showTip(); });
  sp.addEventListener('mouseleave', stopHold);
  sp.addEventListener('pointerdown', ev => {
    ev.stopPropagation();
    if (statusHoldTimer) clearTimeout(statusHoldTimer);
    statusHoldTimer = setTimeout(showTip, 180);
  });
  sp.addEventListener('pointerup', stopHold);
  sp.addEventListener('pointercancel', stopHold);
  return sp;
}

function isEnemyTargetable(e) {
  return !!e && (e.hp > 0 || !!e.coreBurstTurn);
}

function applyEnemyDebuff(e, kind, amt) {
  if (!isEnemyTargetable(e) || amt <= 0) return false;
  const el = document.getElementById('enemy-' + e.uid);
  if (e.artifact > 0) {
    e.artifact--;
    if (el) {
      pulseAura(el, 'aura-pulse-gold');
      popUnitText(el, '⚙️ 人工製品抵禦!', '#fde047');
    }
    return false;
  }
  e[kind] = (e[kind] || 0) + amt;
  if (kind === 'vuln') {
    const C = G.combat;
    if (C.powerDesOverload > 0) {
      if (C.enemyTurnVuln !== null) C.nextTurnExtraDraw += C.powerDesOverload;
      else C.pendingCardDraw += C.powerDesOverload;
      gainPlayerBlock(C, C.powerDesOverloadBlock);
    }
    if (G.relics.includes('rel_snow')) hitEnemy(e, 4, true);
  }
  return true;
}

function applyPlayerDebuff(C, kind, amt) {
  if (C.artifact > 0) {
    C.artifact--;
    return false;
  }
  C[kind] = (C[kind] || 0) + amt;
  return true;
}

function allEnemiesDefeated(enemies) {
  return enemies.every(enemy => enemy.hp <= 0 && !enemy.coreBurstTurn);
}

function hitEnemy(e, dmg, ignoreBlock = false, isAttack = false, includesWeakBonus = false) {
  if (!e || e.hp <= 0) return;
  const el = document.getElementById('enemy-' + e.uid);
  if (isAttack && e.behavior === 'black_poodle' && dmg > 0) {
    e.str++;
    popUnitText(el, '好戰 · 力量 +1', '#fbbf24');
  }
  if (isAttack && e.behavior === 'hc_knight' && !e._armorTriggeredThisTurn && dmg > 0) {
    e._armorTriggeredThisTurn = true;
    e.block += 3;
    popUnitText(el, '🛡️ 明文鋼鎧 +3盾', '#38bdf8');
  }
  let rem = includesWeakBonus ? dmg : Math.floor(dmg * weakEnemyDamageMultiplier(e, G.combat) * imprintEnemyDamageMultiplier(e));
  if (e.intangible > 0 && rem > 1) rem = 1;
  if (!ignoreBlock && e.block > 0) {
    const abs = Math.min(e.block, rem);
    e.block -= abs; rem -= abs;
    const C = G.combat;
    if (e.block === 0) {
      if (e.behavior === 'hc_sentinel' && !e._pendulumBroken) {
        e._pendulumBroken = true;
        applyEnemyDebuff(e, 'vuln', 1);
        popUnitText(el, '🔔 破盾失衡！易傷 +1', '#fbbf24');
      }
      if (e.behavior === 'hc_boss_inquisitor' && !e._inquisitorBrokenThisTurn) {
        e._inquisitorBrokenThisTurn = true;
        applyEnemyDebuff(e, 'weak', 1);
        popUnitText(el, '⚖️ 法典動搖！虛弱 +1', '#f0abfc');
      }
      if (C && !C.cipherWedgeUsed && G.relics.includes('rel_cipher_wedge')) {
        C.cipherWedgeUsed = true;
        C.energy += 1;
        C.pendingCardDraw += 1;
        popUnitText(document.getElementById('hero-unit'), '🧩 破陣 +1能 +1牌', '#fbbf24');
      }
    }
  }
  spawnSlashVFX(el, ignoreBlock ? '#38bdf8' : '#fde047');
  if (rem > 0 && e.invincibleCap > 0) {
    const capLeft = Math.max(0, e.invincibleLeft || 0);
    if (capLeft <= 0) {
      popUnitText(el, '🛡️ 終焉鎖界!', '#f0d788');
      return;
    }
    if (rem > capLeft) {
      rem = capLeft;
      e.invincibleLeft = 0;
      e.hp = Math.max(0, e.hp - rem);
      popUnitText(el, `-${rem} (鎖界上限)`, '#f0d788');
      if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
      return;
    }
    e.invincibleLeft = capLeft - rem;
  }
  if (rem > 0) {
    const hpBefore = e.hp;
    e.hp = Math.max(0, e.hp - rem);
    if (e.hp === 0 && hpBefore > 0) {
      const C = G.combat;
      if (e.stolenGold > 0) {
        G.gold += e.stolenGold;
        popUnitText(el, `💰 奪回 ${e.stolenGold}G`, '#fde047');
        e.stolenGold = 0;
        updateTopBar();
      }
      if (C && e.id && e.id.startsWith('en_hc_council_')) {
        C.enemies.forEach(other => {
          if (other !== e && other.hp > 0 && other.id && other.id.startsWith('en_hc_council_')) {
            other.str += 1;
            other.block += 6;
            popUnitText(document.getElementById('enemy-' + other.uid), '🤝 同盟誓約 +1力 +6盾', '#fbbf24');
          }
        });
      }
      if (C && e.behavior === 'hc_puppeteer' && !e._splitTriggered) {
        e._splitTriggered = true;
        const hard = (G.ascension || 0) >= 4;
        const pTmpl = getEnemyTmpl('en_hc_puppet');
        if (pTmpl) {
          markEnemiesSeen(['en_hc_puppet']);
          for (let k = 0; k < 2; k++) {
            const pHp = hard ? 20 : 17;
            C.enemies.push({
              ...pTmpl,
              uid: Math.random().toString(36).slice(2),
              name: k === 0 ? '失控木偶・甲' : '失控木偶・乙',
              hp: pHp, maxHp: pHp,
              atk: hard ? 7 : 6, blkBase: 0,
              block: 0, vuln: 0, weak: 0, poison: 0, str: 0,
              artifact: 0, intangible: 0, turn: 0,
              intent: { cat: 'stun', label: '剛斷線・眩暈', icon: '💫', tip: '剛從偶劇師斷線釋放，本回合無法行動。' }
            });
          }
          popUnitText(el, '🧵 斷線釋放！失控木偶 ×2', '#fde047');
        }
      }
      if (C && (e.id === 'en_hc_boss_twin_sun' || e.id === 'en_hc_boss_twin_moon')) {
        C.enemies.forEach(other => {
          if (other !== e && other.hp > 0 && !other._eclipseAwakened &&
              (other.id === 'en_hc_boss_twin_sun' || other.id === 'en_hc_boss_twin_moon')) {
            other._eclipseAwakened = true;
            other.weak = other.vuln = other.poison = 0;
            other.str += 2;
            other.block += 14;
            popUnitText(document.getElementById('enemy-' + other.uid), '🌗 日蝕覺醒！+2力 +14盾', '#f472b6');
          }
        });
      }
    }
    if (e.hp === 0 && e.behavior === 'boss_ddos') {
      const C = G.combat;
      e.block = e.weak = e.vuln = e.poison = 0;
      e.coreProtocol ??= G.ascension >= 4 ? 15 : 10;
      // 若在敵方行動中降至零血，從下個敵方回合才開始計算。
      e.coreBurstTurn = C.turnNum + 1 + Number(C.enemyTurnVuln !== null);
      e.intent = { cat: 'core_burst', icon: '🌩️', label: '核心自爆', skillName: '核心自爆',
        tip: `歸零後的第二個敵方回合自爆，造成 ${e.coreProtocol} 點傷害，可用格擋抵消。` };
    }
    if (Number.isFinite(e.bruteDamage) && e.hp > 0) {
      e.bruteDamage += hpBefore - e.hp;
      if (e.bruteDamage >= e.bruteThreshold) {
        e.bruteDamage = null;
        e.str = 0;
        e.bruteForce = 0;
        e.intent = { cat: 'stun', label: '眩暈', icon: '💫', tip: '本回合無法行動。' };
        popUnitText(el, '力量歸零 · 眩暈', '#f0d788');
      }
    }
    popUnitText(el, `-${rem}`, '#f87171');
    if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  } else {
    popUnitText(el, '格擋', '#38bdf8');
  }
}

function setDesStance(nextStance) {
  const C = G.combat;
  if (C.desStance !== nextStance) {
    C.turnStanceChanges++;
    if (C.turnStanceChanges === 2 && C.powerDesParity > 0) {
      const parityGain = C.powerDesParity * 7;
      gainPlayerBlock(C, parityGain);
      popUnitText(document.getElementById('hero-unit'), `終輪護陣 +${parityGain}盾`, '#38bdf8');
    }
    if (C.powerDesMirror > 0) {
      const stacks = C.powerDesMirror;
      gainPlayerBlock(C, 2 * stacks);
      for (let k = 0; k < stacks; k++) {
        const alive = C.enemies.filter(e => e.hp > 0);
        if (alive.length > 0) hitEnemy(alive[Math.floor(C.combatRng() * alive.length)], 2, true);
      }
      popUnitText(document.getElementById('hero-unit'), stacks > 1 ? `雙態過載 ×${stacks}!` : '雙態過載!', '#fbbf24');
    }
    if (C.powerDesFlow > 0 && C.turnStanceChanges === 1) {
      C.pendingCardDraw += C.powerDesFlow;
    }
  }
  C.desStance = nextStance;
}

function count3DesCard(C) {
  if (G.hero.id !== '3DES') return;
  C.tdesPlayed++;
  C.tdesStage = (C.tdesStage + 1) % 3;
  if (C.tdesStage !== 0) return;
  const block = G.relics.includes('rel_ede') ? 4 : 0;
  gainPlayerBlock(C, block);
  if (block > 0) popUnitText(document.getElementById('hero-unit'), '循環完成 · +' + block + ' 格擋', '#c084fc');
}

function absorbCombatHpDamage(C, damage) {
  if (!(C.pet?.hp > 0) || damage <= 0) return damage;
  C.pet.hp = Math.max(0, C.pet.hp - damage);
  popUnitText(document.getElementById('combat-pet'), C.pet.hp ? '黑貴賓代受傷害' : '黑貴賓已倒下', '#c4b5fd');
  renderCombat();
  return 0;
}

function damageRandomEnemy(C, damage, isAttack = false) {
  const enemies = C.enemies.filter(enemy => enemy.hp > 0);
  if (enemies.length) hitEnemy(enemies[Math.floor(C.combatRng() * enemies.length)], damage, false, isAttack);
}

function gainPlayerBlock(C, amount) {
  if (amount <= 0) return;
  C.block += amount;
  if (C.powerBlockDamage > 0) damageRandomEnemy(C, C.powerBlockDamage);
}

function chooseCombatCard(title, cards, optional = false) {
  if (!cards.length) return Promise.resolve(null);
  return new Promise(resolve => {
    const choose = card => {
      resolveCombatCardChoice = null;
      closeCardModal();
      resolve(card);
    };
    resolveCombatCardChoice = resolve;
    openCustomCardModal(title, cards, choose, true);
    if (optional) {
      const done = document.createElement('button');
      done.className = 'action-btn';
      done.textContent = '完成選擇';
      done.onclick = () => choose(null);
      document.getElementById('modal-cards').prepend(done);
    }
  });
}

function upgradeRandomPermanentCard(C) {
  const cards = G.deck.filter(card => !card.upgraded && card.type !== 'curse' && card.type !== 'status');
  if (!cards.length) return;
  const chosen = cards[Math.floor(C.combatRng() * cards.length)];
  upgradeCardObj(chosen);
  for (const pile of [C.drawPile, C.hand, C.discardPile, C.exhaustPile]) {
    const copy = pile.find(card => card.uid === chosen.uid);
    if (copy) upgradeCardObj(copy);
  }
  popUnitText(document.getElementById('hero-unit'), chosen.name + '永久升級', '#4ade80');
}

async function triggerAes(stepIdx, token) {
  const C = G.combat;
  if (C.isFinalAes && stepIdx === 2) return;
  if (!C.litNewStepThisTurn && !C.aesSteps[stepIdx]) {
    C.litNewStepThisTurn = true;
    if (C.powerAesInverse > 0) {
      gainPlayerBlock(C, C.powerAesInverse);
      popUnitText(document.getElementById('hero-unit'), `逆矩陣封存 +${C.powerAesInverse}盾`, '#38bdf8');
    }
  }
  C.aesSteps[stepIdx] = true;
  const needMix = !C.isFinalAes;
  if (C.aesSteps[0] && C.aesSteps[1] && (needMix ? C.aesSteps[2] : true) && C.aesSteps[3]) {
    const dmg = 8 + C.powerAes;
    const blk = 5 + (G.relics.includes('rel_fips') ? 3 : 0);
    C.enemies.forEach(e => { if (e.hp > 0) hitEnemy(e, dmg, true); });
    gainPlayerBlock(C, blk);
    if (C.powerAesMana > 0) {
      C.energy += C.powerAesMana;
      popUnitText(document.getElementById('hero-unit'), `💠 +${C.powerAesMana}能`, '#38bdf8');
    }
    C.aesSteps = [false, false, false, false];
    C.aesBurstThisTurn = true;
    popUnitText(document.getElementById('hero-unit'), '⚡ AES 爆發!', '#38bdf8');
    pulseAura(document.getElementById('hero-unit'), 'aura-pulse-blue');
    await drawCardsAnimated(1, token);
  }
}

function onPlayerCardPlayedEnemies(C, card) {
  if (!C || !Array.isArray(C.enemies)) return;
  C.enemies.forEach(e => {
    if (!e || e.hp <= 0) return;
    if (e.hasImprint) {
      e.imprint = (e.imprint || 0) + 1;
    }
    if (e.behavior === 'hc_boss_inquisitor') {
      if (C.playedThisTurn >= 5) {
        const eEl = document.getElementById('enemy-' + e.uid);
        e.block += 3;
        popUnitText(eEl, '⚖️ 明文天秤 +3盾', '#38bdf8');
      }
    }
  });
}

async function playCard(handIdx, targetIdx, dropX, dropY) {
  if (isBusy || !G || !G.combat) return;
  const C = G.combat;
  const card = C.hand[handIdx];
  if (!card || card.cost > C.energy || cardPlayBlockReason(card, C)) return;

  const token = actionToken;
  isBusy = true;

  C.energy -= card.cost;
  C.hand.splice(handIdx, 1);
  C.playedThisTurn++;
  gainPlayerBlock(C, C.powerTdesEternal);

  if (card.type !== 'power' && !card.exhaust) {
    spawnDiscardFly(dropX || window.innerWidth / 2, dropY || window.innerHeight / 2);
  }

  if (card.type === 'status') {
    count3DesCard(C);
    exhaustCard(card, true, dropX, dropY);
    onPlayerCardPlayedEnemies(C, card);
    renderCombat();
    if (C.pendingCardDraw > 0) {
      const stDraw = C.pendingCardDraw;
      C.pendingCardDraw = 0;
      await drawCardsAnimated(stDraw, token);
      if (token !== actionToken) return;
      renderCombat();
    }
    if (allEnemiesDefeated(C.enemies)) {
      await sleep(320);
      if (token !== actionToken) return;
      isBusy = false;
      winCombat();
      return;
    }
    isBusy = false;
    return;
  }

  const target = (targetIdx >= 0 && isEnemyTargetable(C.enemies[targetIdx]))
    ? C.enemies[targetIdx]
    : C.enemies.find(isEnemyTargetable);
  if (targetIdx >= 0 && cardNeedsSingleTarget(card)) faceFlank(C, target);

  let attackHits = card.hits;
  if (card.special === 'tdes_corrupt_strike') {
    const isCorruption = held => held.type === 'curse' || held.type === 'status';
    const corrupted = [];
    for (const pile of ['hand', 'discardPile', 'drawPile']) {
      corrupted.push(...C[pile].filter(isCorruption));
      C[pile] = C[pile].filter(held => !isCorruption(held));
    }
    corrupted.forEach(held => exhaustCard(held, false));
    attackHits = corrupted.length;
  } else if (card.special === 'tdes_soul_pyre') {
    const burned = C.hand.splice(0);
    attackHits = burned.length;
    burned.forEach((bc, i) => exhaustCard(bc, true, window.innerWidth * 0.5 + (i - (burned.length - 1) / 2) * 95, window.innerHeight * 0.66, i * 75));
    C.nextTurnExtraDraw += 2;
    gainPlayerBlock(C, attackHits * 4);
    const message = attackHits > 0 ? `🔥 焚魂 ×${attackHits} 下回+2牌` : '🔥 下回+2牌';
    popUnitText(document.getElementById('hero-unit'), message, '#e879f9');
  }

  const debuffsBeforeAttack = card.special === 'tdes_ede_slam';
  const applyCardDebuffs = () => {
    const debuffTargets = card.aoe ? C.enemies.filter(isEnemyTargetable) : (target ? [target] : []);
    if (card.vuln > 0) {
      debuffTargets.forEach(t => { if (isEnemyTargetable(t)) applyEnemyDebuff(t, 'vuln', card.vuln); });
    }
    if (card.weak > 0) {
      debuffTargets.forEach(t => { if (isEnemyTargetable(t)) applyEnemyDebuff(t, 'weak', card.weak); });
    }
    if (card.poison > 0) {
      debuffTargets.forEach(t => { if (isEnemyTargetable(t)) applyEnemyDebuff(t, 'poison', card.poison); });
    }
  };
  if (debuffsBeforeAttack) applyCardDebuffs();

  let ritualKilled = false;
  if (card.type === 'attack') {
    const heroEl = document.getElementById('hero-unit');
    const baseDmg = calcCardRawDmg(card, target);
    const targets = card.aoe ? C.enemies.filter(isEnemyTargetable) : (target ? [target] : []);
    const targetWasAlive = !!(target && target.hp > 0);
    const triggerNecro = attackHits > 0 && card.cost >= 2 && G.relics.includes('rel_necronomicon') && !C.necroUsed;
    if (triggerNecro) C.necroUsed = true;
    const passes = triggerNecro ? 2 : 1;
    for (let pass = 0; pass < passes; pass++) {
      if (pass === 1) {
        if (targets.every(t => t.hp <= 0)) break;
        popUnitText(heroEl, '📕 死靈重播!', '#f43f5e');
        pulseAura(heroEl, 'aura-pulse-purple');
        await animSleep(130);
        if (token !== actionToken) return;
      }
      for (let h = 0; h < attackHits; h++) {
        if (token !== actionToken) return;
        heroEl.classList.remove('lunge'); void heroEl.offsetWidth; heroEl.classList.add('lunge');
        targets.forEach(t => {
          if (t.hp > 0) hitEnemy(t, calcDmg(baseDmg, t), false, true, true);
          else if (t.coreBurstTurn && h === 0) popUnitText(document.getElementById('enemy-' + t.uid), '核心無敵', '#93c5fd');
        });
        renderCombat();
        if (h + 1 < attackHits) await animSleep(115);
      }
    }
    if (targetWasAlive && target.hp <= 0) {
      ritualKilled = true;
    }
    C.nextAtkBonus = 0;
    if (G.relics.includes('rel_whet_charm') && !C.firstAtkDone) {
      targets.forEach(t => { if (isEnemyTargetable(t)) applyEnemyDebuff(t, 'vuln', 1); });
    }
    C.firstAtkDone = true;

    C.atkCounter++;
    C.turnAtkCount++;
    if (G.relics.includes('rel_shuriken') && C.turnAtkCount === 3) {
      C.bonusStr += 1;
      popUnitText(document.getElementById('hero-unit'), '⚙️ 力量 +1!', '#fbbf24');
    }
    if (G.relics.includes('rel_ornamental_fan') && C.turnAtkCount === 3) {
      gainPlayerBlock(C, 6);
      popUnitText(document.getElementById('hero-unit'), '🪭 +6盾', '#38bdf8');
    }
    if (G.relics.includes('rel_rsa') && C.atkCounter % 4 === 0) {
      await sleep(140);
      C.enemies.forEach(e => { if (e.hp > 0) hitEnemy(e, 7, true); });
    }
  }

  if (card.type === 'skill') {
    C.turnSkillCount++;
    if (G.relics.includes('rel_kunai') && C.turnSkillCount === 3) {
      gainPlayerBlock(C, 5);
      popUnitText(document.getElementById('hero-unit'), '🧭 +5盾', '#38bdf8');
    }
  }

  const blk = calcCardBlk(card);
  if (card.type === 'skill' && G.relics.includes('rel_checksum') && !C.firstSkillDone) {
    C.firstSkillDone = true;
  }
  const grantCardBlock = () => {
    if (blk <= 0) return;
    gainPlayerBlock(C, blk);
    const heroEl = document.getElementById('hero-unit');
    popUnitText(heroEl, `+${blk}盾`, '#38bdf8');
    pulseAura(heroEl, 'aura-pulse-blue');
  };
  if (card.special !== 'tdes_firewall') grantCardBlock();

  if (G.relics.includes('rel_hmac') && C.playedThisTurn === 3) {
    gainPlayerBlock(C, 5);
    popUnitText(document.getElementById('hero-unit'), '🔏 +5盾', '#38bdf8');
  }

  if (card.energyGain > 0) C.energy += card.energyGain;

  if (!debuffsBeforeAttack) applyCardDebuffs();

  let aesTriggered = [];
  let pendingInject = null;
  let extraDrawAfter = 0;
  let stanceHandled = false;
  switch (card.special) {
    case 'des_r': setDesStance('R'); stanceHandled = true; break;
    case 'des_l': setDesStance('L'); stanceHandled = true; break;
    case 'des_swap': setDesStance(C.desStance === 'L' ? 'R' : 'L'); stanceHandled = true; break;
    case 'des_feistel':
      if (C.desStance === 'R') { gainPlayerBlock(C, 5); setDesStance('L'); }
      else setDesStance('R');
      stanceHandled = true;
      break;
    case 'des_overload':
      C.powerDesOverload++;
      C.powerDesOverloadBlock += card.upgraded ? 5 : 4;
      break;
    case 'tdes_exploit_weakness':
      C.powerTdesExploitWeakness++;
      pulseAura(document.getElementById('hero-unit'), 'aura-pulse-purple');
      break;
    case 'tdes_press_opening':
      C.bonusStr += target?.weak || 0;
      break;
    case 'des_end_process':
      C.bonusStr += target?.vuln || 0;
      break;
    case 'des_reversal':
      if (C.desStance === 'R') {
        C.nextAtkBonus += 4;
        setDesStance('L');
      } else {
        setDesStance('R');
      }
      stanceHandled = true;
      break;
    case 'des_rush': if (C.desStance === 'L') extraDrawAfter += 1; break;
    case 'des_shift_draw': if (C.turnStanceChanges > 0) extraDrawAfter += 1; break;
    case 'des_link_chain': setDesStance('L'); stanceHandled = true; break;
    case 'des_guardstep': C.nextAtkBonus += 3; break;
    case 'des_ambush': if (target && target.vuln > 0) { C.energy += 1; popUnitText(document.getElementById('hero-unit'), '+1 能量!', '#fde047'); } break;
    case 'des_flip_guard': if (C.desStance === 'R') extraDrawAfter += 1; break;
    case 'des_bloodrush': {
      const brLoss = calcTungstenLoss(3);
      if (brLoss > 0) G.hp = Math.max(1, G.hp - brLoss);
      popUnitText(document.getElementById('hero-unit'), brLoss > 0 ? `-${brLoss} HP` : '🔩 免傷!', brLoss > 0 ? '#ef4444' : '#38bdf8');
      break;
    }
    case 'power_des_flow': C.powerDesFlow += 1; pulseAura(document.getElementById('hero-unit'), 'aura-pulse-gold'); break;
    case 'power_dexterity': C.dexterity += 1; break;
    case 'power_des_parity': C.powerDesParity += 1; break;
    case 'power_des_exhaust': C.powerDesExhaust += 1; break;
    case 'des_strength': C.bonusStr += 2; break;
    case 'power_des_blade':
      C.powerDesBlade++;
      C.bonusStr += 2;
      pulseAura(document.getElementById('hero-unit'), 'aura-pulse-gold');
      break;
    case 'next_atk_6': C.nextAtkBonus += card.upgraded ? 9 : 6; break;
    case 'next_turn_draw': C.nextTurnExtraDraw += 1; break;
    case 'cleanse_status':
    case 'des_exhaust_fault': {
      const isFault = x => x.type === 'status' || (card.special === 'des_exhaust_fault' && x.type === 'curse');
      const removedSt = C.hand.filter(isFault);
      C.hand = C.hand.filter(x => !isFault(x));
      removedSt.forEach((st, i) => exhaustCard(st, true, window.innerWidth * 0.5 + (i - (removedSt.length - 1) / 2) * 110, window.innerHeight * 0.66, i * 85));
      break;
    }
    case 'power_des_mirror': C.powerDesMirror += 1; pulseAura(document.getElementById('hero-unit'), 'aura-pulse-gold'); break;
    case 'tdes_e': break;
    case 'tdes_d': break;
    case 'tdes_d_draw':
      if (C.tdesStage === 1) extraDrawAfter += 1;
      break;
    case 'tdes_d_rebate':
      if (C.tdesStage === 1) {
        C.energy += 1;
        popUnitText(document.getElementById('hero-unit'), '+1 能量', '#fde047');
      }
      break;
    case 'tdes_purge_fault': {
      const index = C.hand.findIndex(c => c.type === 'curse' || c.type === 'status');
      if (index >= 0) exhaustCard(C.hand.splice(index, 1)[0], true);
      break;
    }
    case 'tdes_d_cleanse': {
      const removedSt = C.hand.filter(x => x.type === 'status');
      C.hand = C.hand.filter(x => x.type !== 'status');
      removedSt.forEach((st, i) => exhaustCard(st, true, window.innerWidth * 0.5 + (i - (removedSt.length - 1) / 2) * 110, window.innerHeight * 0.66, i * 85));
      break;
    }
    case 'tdes_firewall':
    case 'tdes_burn_shield': {
      const chosen = await chooseCombatCard('選擇一張手牌消耗', C.hand);
      if (token !== actionToken) return;
      if (chosen) exhaustCard(C.hand.splice(C.hand.indexOf(chosen), 1)[0]);
      if (card.special === 'tdes_firewall') grantCardBlock();
      break;
    }
    case 'beta_rebirth': {
      for (let i = 0; i < 2 && C.hand.length < HAND_LIMIT && C.exhaustPile.length; i++) {
        const chosen = await chooseCombatCard('選擇至多兩張牌返回手牌', C.exhaustPile, true);
        if (token !== actionToken) return;
        if (!chosen) break;
        C.hand.push(C.exhaustPile.splice(C.exhaustPile.indexOf(chosen), 1)[0]);
      }
      break;
    }
    case 'beta_exhaust_draw': C.powerExhaustDraw++; break;
    case 'beta_exhaust_block': C.powerExhaustBlock += card.upgraded ? 4 : 3; break;
    case 'beta_barricade': C.barricade = true; break;
    case 'beta_block_power': C.powerBlockDamage += card.upgraded ? 8 : 6; break;
    case 'beta_tamper': {
      const selected = C.hand.filter(held => held.type !== 'attack');
      C.hand = C.hand.filter(held => held.type === 'attack');
      for (const held of selected) {
        exhaustCard(held);
        gainPlayerBlock(C, card.upgraded ? 6 : 4);
      }
      break;
    }
    case 'beta_steady':
      for (let i = 0; i < 2; i++) {
        await injectStatusCard('st_wep', 'hand', document.getElementById('hero-unit'), token);
        if (token !== actionToken) return;
      }
      break;
    case 'beta_blood': {
      const hpLoss = { tdes_c_cleave: 1, tdes_u_blood: 3, tdes_r_leaker: 6 };
      const cost = calcTungstenLoss(hpLoss[card.id]);
      G.hp = Math.max(0, G.hp - cost);
      if (G.hp <= 0 && !trySaveFromDeath(document.getElementById('hero-unit'))) {
        isBusy = false;
        showEnding(false);
        return;
      }
      break;
    }
    case 'beta_bookworm': if (ritualKilled) upgradeRandomPermanentCard(C); break;
    case 'tdes_ember': if (C.turnExhaustCount > 0) extraDrawAfter += 1; break;
    case 'tdes_ember_next': if (C.turnExhaustCount > 0) C.nextTurnExtraDraw += 1; break;
    case 'power_tdes_draw': C.powerTdesDraw += 1; pulseAura(document.getElementById('hero-unit'), 'aura-pulse-purple'); break;
    case 'power_tdes_gate': C.powerTdesGate += 1; break;
    case 'tdes_fortify': {
      const addB = Math.max(6, Math.floor(C.block * 0.5));
      gainPlayerBlock(C, addB);
      popUnitText(document.getElementById('hero-unit'), `+${addB}盾`, '#38bdf8');
      break;
    }
    case 'tdes_void_bastion':
      G.hp = Math.min(G.maxHp, G.hp + 4);
      popUnitText(document.getElementById('hero-unit'), '+4 HP', '#4ade80');
      break;
    case 'tdes_fortress_art':
      C.artifact += 1;
      popUnitText(document.getElementById('hero-unit'), '⚙️ 人工製品 +1!', '#fde047');
      break;
    case 'power_retain': C.powerRetain += 1; pulseAura(document.getElementById('hero-unit'), 'aura-pulse-gold'); break;
    case 'power_tdes_eternal':
      C.powerTdesEternal = (C.powerTdesEternal || 0) + 1;
      pulseAura(document.getElementById('hero-unit'), 'aura-pulse-purple');
      break;
    case 'power_tdes_void':
      C.powerTdesVoid += 3;
      pulseAura(document.getElementById('hero-unit'), 'aura-pulse-purple');
      break;
    case 'counter_8': {
      if (target?.hp > 0 && target.intent?.cat === 'attack') hitEnemy(target, 7);
      break;
    }
    case 'aes_1': aesTriggered = [0]; break;
    case 'aes_2': aesTriggered = [1]; break;
    case 'aes_2_dex': if (C.aesBurstThisTurn) C.dexterity += 1; aesTriggered = [1]; break;
    case 'aes_3': aesTriggered = [2]; break;
    case 'aes_burst_strike': aesTriggered = [2]; break;
    case 'aes_burst_draw': if (C.aesBurstThisTurn) C.nextTurnExtraDraw += 1; break;
    case 'aes_4': case 'aes_4_scale': aesTriggered = [3]; break;
    case 'aes_12': aesTriggered = [0, 1]; break;
    case 'aes_13': aesTriggered = [0, 2]; break;
    case 'aes_14': aesTriggered = [0, 3]; break;
    case 'aes_23': aesTriggered = [1, 2]; break;
    case 'aes_24': aesTriggered = [1, 3]; break;
    case 'aes_34': aesTriggered = [2, 3]; break;
    case 'aes_scan': {
      const lit = C.aesSteps.filter(Boolean).length;
      if (lit > 0) { gainPlayerBlock(C, lit * 2); popUnitText(document.getElementById('hero-unit'), `+${lit * 2}盾`, '#38bdf8'); }
      break;
    }
    case 'aes_cascade': {
      const order = C.isFinalAes ? [0, 1, 3] : [0, 1, 2, 3];
      const nextStep = order.find(i => !C.aesSteps[i]);
      if (nextStep !== undefined) aesTriggered = [nextStep];
      break;
    }
    case 'power_aes_mana': C.powerAesMana += 1; pulseAura(document.getElementById('hero-unit'), 'aura-pulse-blue'); break;
    case 'aes_nova': if (C.aesBurstThisTurn || C.aesSteps.filter(Boolean).length >= 2) extraDrawAfter += 2; break;
    case 'aes_ready_draw': extraDrawAfter += C.aesSteps.filter(Boolean).length >= 2 ? 2 : 1; break;
    case 'aes_full_round': aesTriggered = C.isFinalAes ? [0, 1, 3] : [0, 1, 2, 3]; break;
    case 'power_aes_arch': C.powerAesArch += 1; pulseAura(document.getElementById('hero-unit'), 'aura-pulse-blue'); break;
    case 'power_aes_inverse': C.powerAesInverse += 5; break;
    case 'power_aes': C.powerAes += 5; pulseAura(document.getElementById('hero-unit'), 'aura-pulse-gold'); break;
    case 'add_wep': pendingInject = { cardId: 'st_wep', dest: 'discard' }; break;
    case 'uni_heal_4':
      G.hp = Math.min(G.maxHp, G.hp + 4);
      pulseAura(document.getElementById('hero-unit'), 'aura-pulse-blue');
      popUnitText(document.getElementById('hero-unit'), '💚 +4 HP', '#4ade80');
      break;
    case 'uni_artifact_1':
      C.artifact += 1;
      pulseAura(document.getElementById('hero-unit'), 'aura-pulse-gold');
      popUnitText(document.getElementById('hero-unit'), '⚙️ 人工製品 +1!', '#fde047');
      break;
    case 'uni_intangible_1':
      C.intangible += 1;
      pulseAura(document.getElementById('hero-unit'), 'aura-pulse-purple');
      popUnitText(document.getElementById('hero-unit'), '👻 無實體 +1!', '#e2e8f0');
      break;
    case 'uni_upgrade_all': {
      let upCnt = 0;
      [C.hand, C.drawPile, C.discardPile].forEach(pile => {
        pile.forEach(x => {
          if (!x.upgraded && x.type !== 'status' && x.type !== 'curse') {
            upgradeCardObj(x);
            upCnt++;
          }
        });
      });
      pulseAura(document.getElementById('hero-unit'), 'aura-pulse-gold');
      popUnitText(document.getElementById('hero-unit'), `⚒️ 全軍鍛造 ×${upCnt}`, '#fde047');
      break;
    }
    case 'evc_bite_heal': {
      const hAmt = card.upgraded ? 3 : 2;
      G.hp = Math.min(G.maxHp, G.hp + hAmt);
      popUnitText(document.getElementById('hero-unit'), `🩸 +${hAmt} HP`, '#4ade80');
      break;
    }
    case 'evc_jax_str': {
      const strGain = card.upgraded ? 3 : 2;
      const jaxLoss = calcTungstenLoss(3);
      if (jaxLoss > 0) G.hp = Math.max(1, G.hp - jaxLoss);
      C.bonusStr += strGain;
      pulseAura(document.getElementById('hero-unit'), 'aura-pulse-gold');
      popUnitText(document.getElementById('hero-unit'), `⚡ ${jaxLoss > 0 ? `-${jaxLoss}HP ` : ''}力量 +${strGain}!`, '#fbbf24');
      break;
    }
    case 'evc_ritual_kill': {
      if (ritualKilled) {
        const gain = card.upgraded ? 5 : 3;
        const deckCard = G.deck.find(dc => dc.uid === card.uid);
        if (deckCard) {
          deckCard.ritualBonus = (deckCard.ritualBonus || 0) + gain;
          deckCard.damage += gain;
          deckCard.desc = deckCard.desc.replace(/(\d+)(\s*點?傷害)/, `${deckCard.damage}$2`);
        }
        card.ritualBonus = (card.ritualBonus || 0) + gain;
        card.damage += gain;
        card.desc = card.desc.replace(/(\d+)(\s*點?傷害)/, `${card.damage}$2`);
        pulseAura(document.getElementById('hero-unit'), 'aura-pulse-purple');
        popUnitText(document.getElementById('hero-unit'), `🗡️ 儀式密刃永久 +${gain} 傷!`, '#f0abfc');
      }
      break;
    }
  }

  // DES 核心被動：未指定特殊控態時，打出攻擊牌自動切 R 態、技能牌自動切 L 態
  if (G.hero.id === 'DES' && !stanceHandled) {
    if (card.type === 'attack') setDesStance('R');
    else if (card.type === 'skill') setDesStance('L');
  }
  count3DesCard(C);
  onPlayerCardPlayedEnemies(C, card);

  // 遺物：匯流排殘影（打出能力牌時隨機 1 張 >0 費手牌本回合變 0 費）& 快捷索引環（首張能力或消耗牌抽 1）
  if (card.type === 'power' && G.relics.includes('rel_mummified_bus') && C.hand.length > 0) {
    const cands = C.hand.filter(c => c.cost > 0 && c.type !== 'status' && c.type !== 'curse');
    if (cands.length > 0) {
      const pick = cands[Math.floor((C.combatRng ? C.combatRng() : Math.random()) * cands.length)];
      if (typeof pick._turnFreeOrig !== 'number') pick._turnFreeOrig = pick.cost;
      pick.cost = 0;
      popUnitText(document.getElementById('hero-unit'), `🖐️ ${pick.name} 本回0費!`, '#a78bfa');
    }
  }
  if (!C.ringletUsed && (card.type === 'power' || card.exhaust) && G.relics.includes('rel_key_ringlet')) {
    C.ringletUsed = true;
    extraDrawAfter += 1;
    popUnitText(document.getElementById('hero-unit'), '💍 +1牌', '#fde047');
  }

  if (card.type !== 'power') {
    if (typeof card._turnFreeOrig === 'number') { card.cost = card._turnFreeOrig; delete card._turnFreeOrig; }
    if (card.exhaust) exhaustCard(card, true, dropX, dropY);
    else C.discardPile.push(card);
  }
  renderCombat();

  if (pendingInject) {
    await injectStatusCard(pendingInject.cardId, pendingInject.dest, document.getElementById('hero-unit'), token);
    if (token !== actionToken) return;
  }

  for (const sIdx of aesTriggered) {
    await triggerAes(sIdx, token);
    if (token !== actionToken) return;
  }
  const focus = card.special === 'beta_focus';
  const totalDraw = focus ? card.draw : (card.draw || 0) + extraDrawAfter + C.pendingCardDraw;
  C.pendingCardDraw = 0;
  if (totalDraw > 0) {
    await drawCardsAnimated(totalDraw, token);
    if (token !== actionToken) return;
  }
  if (focus) C.drawLocked = true;

  if (allEnemiesDefeated(C.enemies)) {
    await sleep(320);
    if (token !== actionToken) return;
    isBusy = false;
    winCombat();
    return;
  }

  if (G.tutorial?.phase === 'attack') G.tutorial.phase = 'guard';
  else if (G.tutorial?.phase === 'guard') G.tutorial.phase = 'end';
  isBusy = false;
  renderCombat();
}

async function triggerBurnStatusCard(card, token) {
  const C = G && G.combat;
  if (!C) return;
  const hEl = document.getElementById('hero-unit');
  const startX = window.innerWidth * 0.5;
  const startY = window.innerHeight - 110;
  const midX = window.innerWidth * 0.44;
  const midY = window.innerHeight * 0.42;

  const wrap = document.createElement('div');
  wrap.className = 'burn-trigger-wrap';
  wrap.style.left = startX + 'px';
  wrap.style.top = startY + 'px';
  wrap.innerHTML = `<div class="inject-dest-pill idp-burn">🔥 ${card.name} · 回合末反噬</div>`;
  wrap.appendChild(buildCardElement(card, null, true));
  document.body.appendChild(wrap);

  // 階段 1：卡牌自手牌升起至畫面中段展示
  requestAnimationFrame(() => {
    wrap.style.left = midX + 'px';
    wrap.style.top = midY + 'px';
    wrap.classList.add('show');
  });
  await animSleep(260);
  if (token !== actionToken || !G || !G.combat) { wrap.remove(); return; }

  // 階段 2：紅光爆閃並使我方角色直接失去生命值（無視格擋；無實體時降為 1）
  wrap.classList.add('flare');
  spawnSlashVFX(hEl, '#ef4444');
  const burnDamage = calcTungstenLoss(C.intangible > 0 ? 1 : 3);
  const bDmg = absorbCombatHpDamage(C, burnDamage);
  if (bDmg > 0) {
    G.hp = Math.max(0, G.hp - bDmg);
    popUnitText(hEl, `-${bDmg}`, '#ef4444');
    if (hEl) { hEl.classList.remove('shake'); void hEl.offsetWidth; hEl.classList.add('shake'); }
    if (G.hp <= 0) trySaveFromDeath(hEl);
  } else if (burnDamage === 0) {
    popUnitText(hEl, '🔩 鎢桿免傷!', '#38bdf8');
  }
  renderCombat();
  await animSleep(210);
  if (token !== actionToken || !G || !G.combat) { wrap.remove(); return; }

  // 階段 3：飛入棄牌堆後才計入棄牌堆數量
  const discBtn = document.getElementById('btn-discard-pile');
  let endX = window.innerWidth - 52, endY = window.innerHeight - 52;
  if (discBtn) {
    const r = discBtn.getBoundingClientRect();
    endX = r.left + r.width / 2;
    endY = r.top + r.height / 2;
  }
  wrap.classList.remove('show', 'flare');
  wrap.classList.add('flying');
  wrap.style.left = endX + 'px';
  wrap.style.top = endY + 'px';
  await animSleep(220);
  wrap.remove();
  if (token !== actionToken || !G || !G.combat) return;

  C.discardPile.push(card);
  if (discBtn) {
    discBtn.classList.remove('pulse'); void discBtn.offsetWidth; discBtn.classList.add('pulse');
  }
  renderCombat();
}

function resolveEndTurnCurses(C) {
  const heroEl = document.getElementById('hero-unit');
  for (const card of C.hand) {
    let hpLoss = 0;
    switch (card.special) {
      case 'curse_weak':
      case 'curse_frail': {
        const weak = card.special === 'curse_weak';
        const applied = applyPlayerDebuff(C, weak ? 'weak' : 'frail', 1);
        popUnitText(heroEl, applied ? (weak ? '虛弱 +1' : '脆弱 +1') : '人工製品抵禦！', applied ? '#fda4af' : '#fde047');
        break;
      }
      case 'curse_damage': {
        const damage = C.intangible > 0 ? 1 : 2;
        const blocked = Math.min(C.block, damage);
        C.block -= blocked;
        hpLoss = damage - blocked;
        if (!hpLoss) popUnitText(heroEl, '格擋！', '#38bdf8');
        break;
      }
      case 'curse_hand_hp':
        hpLoss = C.hand.length;
        break;
    }
    if (hpLoss > 0) {
      const reduced = calcTungstenLoss(hpLoss);
      hpLoss = absorbCombatHpDamage(C, reduced);
      if (hpLoss > 0) {
        G.hp = Math.max(0, G.hp - hpLoss);
        popUnitText(heroEl, `${card.name} −${hpLoss} HP`, '#f87171');
        if (G.hp <= 0 && !trySaveFromDeath(heroEl)) return;
      } else if (reduced === 0) {
        popUnitText(heroEl, '🔩 鎢桿免傷!', '#38bdf8');
      }
    }
  }
}

async function endPlayerTurn() {
  if (isBusy || !G || !G.combat) return;
  if (G.tutorial && !['end', 'practice'].includes(G.tutorial.phase)) return;
  const token = actionToken;
  isBusy = true;
  cancelCardDrag();
  document.getElementById('btn-end-turn').disabled = true;

  const C = G.combat;
  if (G.relics.includes('rel_sha') && C.energy > 0) {
    gainPlayerBlock(C, C.energy * 5);
    popUnitText(document.getElementById('hero-unit'), `+${C.energy * 5}盾`, '#38bdf8');
  }
  if (G.relics.includes('rel_iron_core') && C.block === 0) {
    gainPlayerBlock(C, 5);
    popUnitText(document.getElementById('hero-unit'), '🪨 +5盾', '#38bdf8');
  }
  if (C.tempStr > 0) {
    C.bonusStr -= C.tempStr;
    C.tempStr = 0;
    popUnitText(document.getElementById('hero-unit'), '🧬 突變力量消退', '#94a3b8');
  }

  // 先扣除本回合用過的虛弱與脆弱，再結算手牌詛咒給下一回合的層數。
  if (C.weak > 0) C.weak--;
  if (C.frail > 0) C.frail--;
  resolveEndTurnCurses(C);
  if (G.hp <= 0) { isBusy = false; showEnding(false); return; }

  // 還原「匯流排殘影」本回合暫時降為 0 費的手牌費用
  C.hand.forEach(c => { if (typeof c._turnFreeOrig === 'number') { c.cost = c._turnFreeOrig; delete c._turnFreeOrig; } });
  const prevTurnPlayed = C.playedThisTurn;
  const carriedEnergy = G.relics.includes('rel_ice_cream') ? C.energy : 0;

  // 棄置／虛無自動消耗／反噬狀態牌分離結算
  const burnHand = C.hand.filter(c => c.special === 'status_burn');
  const etherealHand = C.hand.filter(c => c.ethereal && c.special !== 'status_burn');
  const normalHand = C.hand.filter(c => !c.retain && !c.ethereal && c.special !== 'status_burn');
  C.hand = C.hand.filter(c => c.retain && !c.ethereal && c.special !== 'status_burn');
  C.nextAtkBonus = 0;

  if (normalHand.length > 0) {
    spawnDiscardFly(window.innerWidth / 2, window.innerHeight - 120);
    normalHand.forEach(c => C.discardPile.push(c));
  }
  if (etherealHand.length > 0) {
    C.inTurnEnd = true;
    const step = Math.min(125, Math.max(68, (window.innerWidth * 0.6) / Math.max(1, etherealHand.length)));
    etherealHand.forEach((ec, i) => {
      const sx = window.innerWidth * 0.5 + (i - (etherealHand.length - 1) / 2) * step;
      exhaustCard(ec, true, sx, window.innerHeight * 0.64, i * 95);
    });
    C.inTurnEnd = false;
    popUnitText(document.getElementById('hero-unit'), `✨ 虛無化燼 ×${etherealHand.length}`, '#e879f9');
    renderCombat();
    await sleep(560 + Math.min(360, (etherealHand.length - 1) * 95));
    if (token !== actionToken) return;
    if (allEnemiesDefeated(C.enemies)) {
      await sleep(240);
      if (token !== actionToken) return;
      isBusy = false;
      winCombat();
      return;
    }
  }
  renderCombat();

  // 逐張觸發回合末傷害型狀態牌（展示動畫 -> 造成傷害 -> 飛入棄牌堆）
  for (const bc of burnHand) {
    if (token !== actionToken) return;
    await triggerBurnStatusCard(bc, token);
    if (token !== actionToken) return;
    if (G.hp <= 0) { isBusy = false; showEnding(false); return; }
  }
  if (G.hp <= 0) { isBusy = false; showEnding(false); return; }

  if (C.pet?.hp > 0) {
    damageRandomEnemy(C, C.pet.damage, true);
    renderCombat();
  }
  // 回合結束後，清零明文獵手的「刻印」層數
  C.enemies.forEach(e => { if (e && e.hasImprint) e.imprint = 0; });
  renderCombat();
  if (allEnemiesDefeated(C.enemies)) {
    isBusy = false;
    winCombat();
    return;
  }

  // Boss 戰 BGM 於敵方第 1 回合開始時響起，營造氛圍
  if ((C.kind === 'boss' || C.kind === 'final_boss') && !C.bossBgmStarted) {
    C.bossBgmStarted = true;
    syncBgmForScreen('scr-combat');
  }

  // 本輪敵方攻擊只使用回合開始時已有的易傷，新施加的易傷留到下輪。
  C.forcedSort = 0;
  C.enemyTurnVuln = C.vuln;
  await showTurnBanner('敵方回合', `第 ${C.turnNum} 回合`, token);
  if (token !== actionToken) return;

  // 敵人依序執行各自獨立的意圖與動畫
  // 雙手先一起卸下上一回合的盾，新給同伴的格擋才能跨過同一敵方回合。
  if (C.facingFlank) C.enemies.forEach(e => { e.block = 0; });
  for (const e of C.enemies) {
    if (token !== actionToken) return;
    if (e.coreBurstTurn) {
      if (e.coreBurstTurn > C.turnNum) {
        if (e.vuln > 0) e.vuln--;
        if (e.weak > 0) e.weak--;
        continue;
      }
      const hero = document.getElementById('hero-unit');
      showHeroEffectAnim('核心自爆', `傷害 ${e.coreProtocol}`, 'debuff');
      await animSleep(420);
      if (token !== actionToken) return;
      const incoming = C.intangible > 0 ? 1 : e.coreProtocol;
      const blocked = Math.min(C.block, incoming);
      C.block -= blocked;
      const damage = absorbCombatHpDamage(C, calcTungstenLoss(incoming - blocked));
      G.hp = Math.max(0, G.hp - damage);
      popUnitText(hero, damage ? `-${damage}` : '核心自爆已格擋', damage ? '#ef4444' : '#38bdf8');
      e.coreBurstTurn = null;
      renderCombat();
      if (G.hp <= 0 && !trySaveFromDeath(hero)) { isBusy = false; showEnding(false); return; }
      continue;
    }
    if (e.hp <= 0) continue;

    if (!C.facingFlank) e.block = 0;
    if (e.poison > 0) {
      const poison = e.poison--;
      hitEnemy(e, poison, true);
      renderCombat();
      if (allEnemiesDefeated(C.enemies)) { isBusy = false; winCombat(); return; }
      if (e.hp <= 0) continue;
    }
    let gainedIntangible = false;
    const it = e.intent;
    const eEl = document.getElementById('enemy-' + e.uid);
    const hEl = document.getElementById('hero-unit');

    if (it.gainIntangible) {
      e.intangible++;
      gainedIntangible = true;
      popUnitText(eEl, '無實體 +1', '#c4b5fd');
    }
    if (it.coreGrowth) e.coreProtocol += it.coreGrowth;

    if (it.cat === 'sleep') {
      popUnitText(eEl, '💤 沉睡中...', '#a5b4fc');
      await animSleep(340);
    } else if (it.cat === 'attack') {
      if (e.id === 'en_primordial_wang' && it.skillName) {
        const sub = it.wangFinalBarrage ? '承受住最終 15 連擊即獲勝！' : formatEnemyAttackHits(getEnemyAttackHits(e, C));
        const ok = await playWangSkillCutin(it.skillName, sub, token);
        if (!ok) return;
      }
      if (it.poodleRoar) {
        const roarParts = [];
        let roarBlk = 0;
        if (applyPlayerDebuff(C, 'weak', it.weak || 1)) roarParts.push(`虛弱 +${it.weak || 1}`); else roarBlk++;
        if (applyPlayerDebuff(C, 'frail', it.frail || 1)) roarParts.push(`脆弱 +${it.frail || 1}`); else roarBlk++;
        if (roarParts.length > 0 && !C.rollbackUsed && G.relics.includes('rel_rollback_index')) {
          C.rollbackUsed = true;
          C.nextTurnExtraEnergy += 1;
          C.nextTurnExtraDraw += 1;
          popUnitText(hEl, '⏪ 下回 +1能 +1牌', '#fbbf24');
        }
        if (roarBlk > 0 && roarParts.length === 0) {
          showHeroEffectAnim('低吼', `人工製品抵禦${roarBlk > 1 ? ` ×${roarBlk}` : ''}！`, 'block');
        } else {
          if (roarBlk > 0) roarParts.unshift(`抵禦×${roarBlk}`);
          showHeroEffectAnim('低吼', roarParts.join(' · '), 'debuff');
        }
        renderCombat();
        await animSleep(420);
        if (token !== actionToken) return;
      }
      const leeAttack = e.id === 'en_final_boss' ? beginLeeAttackAnimation(it.nuke, hEl) : null;
      const hits = getEnemyAttackHits(e, C);
      const rapidBarrage = !!(it.wangFinalBarrage || hits.length >= 10);
      for (let hitIndex = 0; hitIndex < hits.length; hitIndex++) {
        if (e.hp <= 0 || e.intent.cat === 'stun') break;
        if (token !== actionToken) return;
        if (leeAttack) await leeAttack.waitForImpact(hitIndex);
        else {
          if (eEl) { eEl.classList.remove('lunge-left'); void eEl.offsetWidth; eEl.classList.add('lunge-left'); }
          await animSleep(rapidBarrage ? 42 : 110);
        }
        const raw = hits[hitIndex];
        if (token !== actionToken) return;

        let rem = raw;
        if (C.block > 0) {
          const abs = Math.min(C.block, rem);
          C.block -= abs; rem -= abs;
        }
        const blockedAll = (rem === 0);
        if (rem >= 2 && rem <= 5 && G.relics.includes('rel_torii_gate')) {
          rem = 1;
          popUnitText(hEl, '⛩️ 鳥居減傷→1', '#fbbf24');
        }
        rem = calcTungstenLoss(rem);
        const petAbsorbed = C.pet?.hp > 0 && rem > 0;
        rem = absorbCombatHpDamage(C, rem);
        spawnSlashVFX(hEl, '#ef4444');
        if (rem > 0) {
          G.hp = Math.max(0, G.hp - rem);
          popUnitText(hEl, `-${rem}`, '#ef4444');
          hEl.classList.remove('shake'); void hEl.offsetWidth; hEl.classList.add('shake');
          if (G.hp <= 0) trySaveFromDeath(hEl);
        } else if (!petAbsorbed) {
          popUnitText(hEl, blockedAll ? '格擋!' : '🔩 鎢桿免傷!', '#38bdf8');
          pulseAura(hEl, 'aura-pulse-blue');
          if (blockedAll && G.relics.includes('rel_zero') && raw > 0) {
            hitEnemy(e, 6, true);
          }
        }
        if (G.relics.includes('rel_thorn_fw') && raw > 0 && e.hp > 0) {
          hitEnemy(e, 3, true);
        }
        renderCombat();
        if (G.hp <= 0) {
          if (leeAttack) await leeAttack.finish();
          if (token !== actionToken) return;
          isBusy = false;
          showEnding(false);
          return;
        }
        if (allEnemiesDefeated(C.enemies)) {
          if (leeAttack) await leeAttack.finish();
          else await animSleep(190);
          if (token !== actionToken) return;
          isBusy = false;
          winCombat();
          return;
        }
        if (!leeAttack) await animSleep(rapidBarrage ? 55 : 165);
      }
      if (leeAttack) {
        await leeAttack.finish();
        if (token !== actionToken) return;
      }
      if (it.wangFinalBarrage && e.hp > 0 && G.hp > 0) {
        e.hp = 0;
        popUnitText(eEl, '原初之王崩解！', '#ff85a2');
        renderCombat();
        await animSleep(480);
        if (token !== actionToken) return;
        isBusy = false;
        winCombat();
        return;
      }
      const gainedStrength = getEnemyAttackStrengthGain(e);
      if (gainedStrength > 0 && e.hp > 0 && e.intent.cat !== 'stun') {
        e.str += gainedStrength;
        popUnitText(eEl, '力量 +' + gainedStrength, '#fbbf24');
      }
      if (it.blk && e.hp > 0) {
        e.block += it.blk;
        pulseAura(eEl, 'aura-pulse-blue');
        popUnitText(eEl, `+${it.blk}盾`, '#38bdf8');
      }
      if (it.allAllyStr && e.hp > 0) {
        C.enemies.forEach(ally => {
          if (ally.hp > 0) {
            ally.str += it.allAllyStr;
            popUnitText(document.getElementById('enemy-' + ally.uid), `力量 +${it.allAllyStr}`, '#fbbf24');
          }
        });
      }
      if (it.clockGain && e.hp > 0) {
        e.clockCharge = Math.min(3, (e.clockCharge || 0) + it.clockGain);
      }
      if (it.automatonDischarge && e.hp > 0) {
        e.clockCharge = 0;
        e.vuln = (e.vuln || 0) + 2;
        popUnitText(eEl, '♨️ 過熱散熱 · 易傷 +2', '#fb923c');
      }
    } else if (it.cat === 'stun') {
      if (e.behavior === 'boss') e.colossusNextTurn = e.turn + 1;
      popUnitText(eEl, '眩暈', '#f0d788');
      await animSleep(380);
    } else if (it.cat === 'defend') {
      if (it.allAllyBlock) {
        C.enemies.forEach(ally => {
          if (ally.hp > 0) {
            ally.block += it.allAllyBlock;
            const aEl = document.getElementById('enemy-' + ally.uid);
            pulseAura(aEl, 'aura-pulse-blue');
            popUnitText(aEl, `+${it.allAllyBlock}盾`, '#38bdf8');
          }
        });
      } else {
        e.block += it.blk;
        pulseAura(eEl, 'aura-pulse-blue');
        popUnitText(eEl, `+${it.blk}盾`, '#38bdf8');
      }
      if (it.stealGold) {
        const stolen = Math.min(G.gold, it.stealGold);
        if (stolen > 0) {
          G.gold -= stolen;
          e.stolenGold = (e.stolenGold || 0) + stolen;
          updateTopBar();
          popUnitText(eEl, `💰 竊走 ${stolen}G`, '#fde047');
        }
      }
      const partner = it.allyBlock && getFlankPartner(e, C);
      if (partner) {
        partner.block += it.allyBlock;
        popUnitText(document.getElementById('enemy-' + partner.uid), `+${it.allyBlock}盾`, '#38bdf8');
      }
      renderCombat();
      await animSleep(230);
    } else if (it.cat === 'buff') {
      if (it.kpaWakeBgm && !C.kpaBgmStarted) {
        C.kpaBgmStarted = true;
        syncBgmForScreen('scr-combat');
      }
      if (e.id === 'en_primordial_wang' && it.skillName) {
        const ok = await playWangSkillCutin(it.skillName, `力量 +${it.buffStr}`, token);
        if (!ok) return;
      }
      if (it.skillName === '終焉覺醒') {
        const subTxt = `+${it.buffStr} 力量 · +${it.blk} 格擋`;
        const ok = await playLeeSkillCutin(it.skillName, subTxt, token);
        if (!ok) return;
        if (it.cleanse) e.weak = e.vuln = e.poison = 0;
        if (it.artifact) e.artifact += it.artifact;
        if (it.frail || it.vuln) {
          const debuffs = [['frail', it.frail, '脆弱'], ['vuln', it.vuln, '易傷']].filter(([, amount]) => amount > 0);
          const applied = debuffs.filter(([kind, amount]) => applyPlayerDebuff(C, kind, amount));
          const results = applied.map(([, amount, name]) => name + ' +' + amount);
          if (applied.length < debuffs.length) results.push('人工製品抵禦');
          showHeroEffectAnim(it.skillName, results.join(' · '), applied.length ? 'debuff' : 'block');
          if (applied.length && !C.rollbackUsed && G.relics.includes('rel_rollback_index')) {
            C.rollbackUsed = true;
            C.nextTurnExtraEnergy += 1;
            C.nextTurnExtraDraw += 1;
          }
        }
      }
      if (it.coreInitial) e.coreProtocol = it.coreInitial;
      if (it.bruteForce) {
        e.bruteForce = it.bruteForce;
        e.str += e.bruteForce;
      }
      if (it.buffStr) e.str += it.buffStr;
      if (it.allAllyStr) {
        C.enemies.forEach(ally => {
          if (ally.hp > 0) {
            ally.str += it.allAllyStr;
            if (ally !== e) popUnitText(document.getElementById('enemy-' + ally.uid), `力量 +${it.allAllyStr}`, '#fbbf24');
          }
        });
      }
      if (it.blk) e.block += it.blk;
      if (it.buffIntangible) {
        e.intangible = (e.intangible || 0) + it.buffIntangible;
        gainedIntangible = true;
      }
      pulseAura(eEl, it.buffIntangible ? 'aura-pulse-purple' : 'aura-pulse-gold');
      const popMsg = it.coreInitial ? '核心協議 ' + it.coreInitial : it.bruteForce ? `暴力破解 · 力量 +${it.bruteForce}` : it.buffIntangible ? '👻 無實體!'
        : it.allAllyStr ? `全體力量+${it.allAllyStr}${it.blk ? ` 盾+${it.blk}` : ''}`
        : (it.skillName === '終焉覺醒' ? `👑 力量+${it.buffStr} 盾+${it.blk}` : `力量+${it.buffStr}${it.blk ? ` 盾+${it.blk}` : ''}`);
      popUnitText(eEl, popMsg, it.buffIntangible ? '#e2e8f0' : '#fbbf24');
      renderCombat();
      await animSleep(320);
    } else if (it.cat === 'debuff') {
      const skillName = it.skillName || '負面干擾';
      const statusList = Array.isArray(it.statusList) && it.statusList.length > 0
        ? it.statusList
        : (it.status ? [it.status] : []);
      if (it.buffStr) e.str += it.buffStr;
      if (it.blk) {
        e.block += it.blk;
        popUnitText(eEl, `+${it.blk}盾`, '#38bdf8');
      }
      if (it.allAllyBlock) {
        C.enemies.forEach(ally => {
          if (ally.hp > 0) {
            ally.block += it.allAllyBlock;
            popUnitText(document.getElementById('enemy-' + ally.uid), `+${it.allAllyBlock}盾`, '#38bdf8');
          }
        });
      }
      if (it.clockGain) {
        e.clockCharge = Math.min(3, (e.clockCharge || 0) + it.clockGain);
      }
      const statusCardName = [...new Set(statusList)].map(id => GAME_DATA.cards[id]?.name || '').filter(Boolean).join('、');
      if (it.specialLeeChallenger) {
        const ok = await playLeeTransformation(skillName, token);
        if (!ok) return;
        e.art = 'boss_final_awakened';
        if (typeof syncDungeonBackdrops === 'function') syncDungeonBackdrops();
        eEl?.classList.add('lee-awakened');
      }
      if (eEl) pulseAura(eEl, 'aura-pulse-purple');
      const appliedParts = [];
      const debuffEntries = [
        ['forcedSort', it.forcedSort || 0, '強制整理'],
        ['vuln', it.vuln || 0, '易傷'],
        ['weak', it.weak || 0, '虛弱'],
        ['frail', it.frail || 0, '脆弱'],
        ['poison', it.poison || 0, '侵蝕']
      ].filter(x => x[1] > 0);
      let blockedCnt = 0;
      let appliedVuln = false, appliedWeak = false, appliedFrail = false;
      for (const [k, amt, lbl] of debuffEntries) {
        if (applyPlayerDebuff(C, k, amt)) {
          appliedParts.push(`${lbl} +${amt}`);
          if (k === 'vuln') appliedVuln = true;
          else if (k === 'weak') appliedWeak = true;
          else if (k === 'frail') appliedFrail = true;
        } else {
          blockedCnt++;
        }
      }
      if (appliedParts.length > 0 && !C.rollbackUsed && G.relics.includes('rel_rollback_index')) {
        C.rollbackUsed = true;
        C.nextTurnExtraEnergy += 1;
        C.nextTurnExtraDraw += 1;
        popUnitText(hEl, '⏪ 下回 +1能 +1牌', '#fbbf24');
      }
      if (blockedCnt > 0 && appliedParts.length === 0) {
        pulseAura(hEl, 'aura-pulse-gold');
        showHeroEffectAnim(skillName, `人工製品抵禦${blockedCnt > 1 ? ` ×${blockedCnt}` : ''}！`, 'block');
      } else {
        pulseAura(hEl, 'aura-pulse-purple');
        if (blockedCnt > 0) appliedParts.unshift(`抵禦×${blockedCnt}`);
        if (statusCardName && appliedParts.length === 0) appliedParts.push(`塞入 ${statusCardName}`);
        const tone = (appliedVuln && !appliedWeak && !appliedFrail) ? 'vuln'
          : ((appliedFrail && !appliedWeak && !appliedVuln) ? 'frail' : 'debuff');
        showHeroEffectAnim(skillName, appliedParts.join(' · '), tone);
      }
      renderCombat();
      if (statusList.length > 0) {
        await animSleep(it.specialLeeChallenger ? 380 : 620);
        if (token !== actionToken) return;
        for (const sid of statusList) {
          await injectStatusCard(sid, it.statusDest || 'discard', eEl, token);
          if (token !== actionToken) return;
        }
      } else {
        await animSleep(760);
      }
    }

    if (e.behavior === 'hc_sentinel' && e.hp > 0) {
      if (!e._pendulumBroken) {
        e.str += 1;
        popUnitText(eEl, '🔔 鐘擺回響 力量 +1', '#fbbf24');
      }
      e._pendulumBroken = false;
    }
    if (e.vuln > 0 && !it.automatonDischarge) e.vuln--;
    if (e.weak > 0) e.weak--;
    if (!gainedIntangible && e.intangible > 0) e.intangible--;
    if (e.intent.cat !== 'stun' || it.cat === 'stun') rollEnemyIntent(e);
  }

  if (token !== actionToken) return;
  if (C.enemyTurnVuln > 0 && C.vuln > 0) C.vuln--;
  C.enemyTurnVuln = null;
  if (C.intangible > 0) C.intangible--;
  C.enemies.forEach(e => {
    if (e.invincibleCap > 0) e.invincibleLeft = e.invincibleCap;
    e._armorTriggeredThisTurn = false;
    e._inquisitorBrokenThisTurn = false;
  });

  if (allEnemiesDefeated(C.enemies)) { isBusy = false; winCombat(); return; }

  C.turnNum++;
  C.playedThisTurn = 0;
  C.drawLocked = false;
  if (C.pet?.hp > 0) {
    C.pet.maxHp++;
    C.pet.hp++;
    C.pet.damage = 6 + Math.floor(C.combatRng() * 2);
  }
  C.turnAtkCount = 0;
  C.turnSkillCount = 0;
  C.turnExhaustCount = 0;
  C.turnStanceChanges = 0;
  C.litNewStepThisTurn = false;
  C.aesBurstThisTurn = false;
  C.packetBufferUsed = false;
  C.cipherWedgeUsed = false;
  C.necroUsed = false;
  C.energy = C.maxEnergy + C.nextTurnExtraEnergy + carriedEnergy;
  C.nextTurnExtraEnergy = 0;
  let extraDraw = C.nextTurnExtraDraw + (G.relics.includes('rel_wang_draw') ? 1 : 0);
  C.nextTurnExtraDraw = 0;
  if (G.relics.includes('rel_quantum') && C.turnNum % 3 === 0) {
    C.energy += 1;
    extraDraw += 1;
    popUnitText(document.getElementById('hero-unit'), '⚛️ +1能 +1牌', '#38bdf8');
  }
  if (G.relics.includes('rel_cache_line') && C.turnNum === 2) {
    C.energy += 1;
    popUnitText(document.getElementById('hero-unit'), '📦 +1能量', '#fde047');
  }
  if (G.relics.includes('rel_pocketwatch') && prevTurnPlayed <= 3) {
    extraDraw += 2;
    popUnitText(document.getElementById('hero-unit'), '⌚ 同步計時 +2牌', '#fde047');
  }
  let tomeBlk = 0;
  if (G.relics.includes('rel_cipher_tome') && C.turnNum === 2) {
    tomeBlk = 4;
    extraDraw += 1;
    popUnitText(document.getElementById('hero-unit'), '📘 +4盾 +1牌', '#38bdf8');
  }
  let hornBlk = 0;
  if (G.relics.includes('rel_horn_cleat') && C.turnNum === 2) {
    hornBlk = 12;
    popUnitText(document.getElementById('hero-unit'), '⚓ +12盾', '#38bdf8');
  }
  const gateTriggers = C.tdesStage === 1 ? C.powerTdesGate : 0;
  if (gateTriggers > 0) {
    extraDraw += gateTriggers;
    popUnitText(document.getElementById('hero-unit'), `三重鑄門 +${gateTriggers * 5}盾 +${gateTriggers}牌`, '#c084fc');
  }
  const blockCarryLimit = (C.powerDesParity * 16) + (C.powerRetain * 12);
  const retainedBlk = C.barricade ? C.block : G.relics.includes('rel_calipers')
    ? Math.max(Math.min(blockCarryLimit, C.block), Math.max(0, C.block - 15))
    : Math.min(blockCarryLimit, C.block);
  C.block = retainedBlk;
  gainPlayerBlock(C, C.powerAesArch * 3);
  gainPlayerBlock(C, tomeBlk);
  gainPlayerBlock(C, hornBlk);
  gainPlayerBlock(C, 5 * gateTriggers);
  if (C.turnNum === 4 && G.relics.includes('rel_stabilizer')) {
    gainPlayerBlock(C, 8);
    C.bonusStr += 1;
    C.dexterity += 1;
    popUnitText(document.getElementById('hero-unit'), '🔋 +8盾 +1力 +1敏捷', '#86efac');
  }
  if (C.powerDesBlade > 0) {
    C.bonusStr += C.powerDesBlade;
    setDesStance('L');
  }
  extraDraw += C.pendingCardDraw;
  C.pendingCardDraw = 0;
  if (C.poison > 0) {
    const poisonDamage = calcTungstenLoss(C.intangible > 0 ? 1 : C.poison);
    const damage = absorbCombatHpDamage(C, poisonDamage);
    C.poison--;
    const heroEl = document.getElementById('hero-unit');
    if (damage > 0) {
      G.hp = Math.max(0, G.hp - damage);
      popUnitText(heroEl, `侵蝕 −${damage} HP`, '#86efac');
      if (G.hp <= 0 && !trySaveFromDeath(heroEl)) { isBusy = false; showEnding(false); return; }
    } else if (poisonDamage === 0) {
      popUnitText(heroEl, '🔩 鎢桿免傷!', '#38bdf8');
    }
  }
  renderCombat();
  if (allEnemiesDefeated(C.enemies)) { isBusy = false; winCombat(); return; }

  // 橫幅：我方回合 + 第 X 回合
  await showTurnBanner('我方回合', `第 ${C.turnNum} 回合`, token);
  if (token !== actionToken) return;

  // 恐懼模式：第一幕非尾關戰鬥的回合觸發支配效果
  if (G.dreadMode && G.act === 1 && C.kind !== 'boss') {
    const dom = getActiveDreadDominion();
    if (dom && dom.id === 'dread_colossus' && C.turnNum % 2 === 0) {
      showHeroEffectAnim(dom.name, '塞入 竄改封包 至抽牌堆', 'debuff');
      await injectStatusCard('st_corrupt', 'draw', null, token);
      if (token !== actionToken) return;
    } else if (dom && dom.id === 'dread_mitm' && C.turnNum === 3) {
      const pParts = [];
      let blkCnt = 0;
      if (applyPlayerDebuff(C, 'frail', 2)) pParts.push('脆弱 +2'); else blkCnt++;
      if (applyPlayerDebuff(C, 'weak', 2)) pParts.push('虛弱 +2'); else blkCnt++;
      if (blkCnt > 0 && pParts.length === 0) {
        showHeroEffectAnim(dom.name, `人工製品抵禦${blkCnt > 1 ? ` ×${blkCnt}` : ''}！`, 'block');
      } else {
        if (blkCnt > 0) pParts.unshift(`抵禦×${blkCnt}`);
        showHeroEffectAnim(dom.name, pParts.join(' · '), 'debuff');
      }
      renderCombat();
      await animSleep(540);
      if (token !== actionToken) return;
    } else if (dom && dom.id === 'dread_ddos') {
      if (C.turnNum % 2 === 0) {
        showHeroEffectAnim(dom.name, '塞入 WEP 雜訊 至抽牌堆', 'debuff');
        await injectStatusCard('st_wep', 'draw', null, token);
        if (token !== actionToken) return;
      }
      if (C.turnNum === 3) {
        if (applyPlayerDebuff(C, 'frail', 2)) {
          showHeroEffectAnim(dom.name, '脆弱 +2', 'frail');
        } else {
          showHeroEffectAnim(dom.name, '人工製品抵禦！', 'block');
        }
        renderCombat();
        await animSleep(540);
        if (token !== actionToken) return;
      }
    } else if (dom && dom.id === 'dread_inquisitor' && C.turnNum === 3) {
      const applied = applyPlayerDebuff(C, 'weak', 1);
      showHeroEffectAnim(dom.name, applied ? '虛弱 +1 · 塞入 竄改封包 ×2' : '人工製品抵禦 · 塞入 竄改封包 ×2', 'debuff');
      renderCombat();
      await injectStatusCard('st_corrupt', 'draw', null, token);
      if (token !== actionToken) return;
      await injectStatusCard('st_corrupt', 'draw', null, token);
      if (token !== actionToken) return;
    } else if (dom && dom.id === 'dread_automaton' && C.turnNum % 2 === 0) {
      showHeroEffectAnim(dom.name, '塞入 WEP 雜訊 至抽牌堆', 'debuff');
      await injectStatusCard('st_wep', 'draw', null, token);
      if (token !== actionToken) return;
    } else if (dom && dom.id === 'dread_twins' && C.turnNum === 3) {
      const applied = applyPlayerDebuff(C, 'vuln', 2);
      showHeroEffectAnim(dom.name, applied ? '易傷 +2 · 塞入 干擾雜波' : '人工製品抵禦 · 塞入 干擾雜波', applied ? 'vuln' : 'debuff');
      renderCombat();
      await injectStatusCard('st_daze', 'hand', null, token);
      if (token !== actionToken) return;
    }
  }

  tickIncenseBurner();
  renderCombat();

  if (G.relics.includes('rel_hourglass')) {
    C.enemies.forEach(e => { if (e.hp > 0) hitEnemy(e, 3, true); });
    renderCombat();
    if (allEnemiesDefeated(C.enemies)) { isBusy = false; winCombat(); return; }
  }

  if (C.powerAesArch > 0) {
    for (let k = 0; k < C.powerAesArch; k++) {
      const order = C.isFinalAes ? [0, 1, 3] : [0, 1, 2, 3];
      const nextStep = order.find(i => !C.aesSteps[i]);
      if (nextStep !== undefined) {
        await triggerAes(nextStep, token);
        if (token !== actionToken) return;
      }
    }
    if (allEnemiesDefeated(C.enemies)) { isBusy = false; winCombat(); return; }
  }

  await drawCardsAnimated(5 + extraDraw, token);
  if (token !== actionToken) return;
  if (G.tutorial?.phase === 'end') G.tutorial.phase = 'practice';
  isBusy = false;
  document.getElementById('btn-end-turn').disabled = false;
  if (G.tutorial) renderCombat();
}

// 會往牌堆塞入其他卡牌的關聯預覽對照表（懸停或檢視時同步展示被塞入卡牌資訊）
const CARD_LINKED_PREVIEW = {
  add_wep: { cardId: 'st_wep', label: '將放入棄牌堆的狀態牌' }
};

function showLinkedCardPreview(cardId, label, anchorEl) {
  const pop = document.getElementById('ev-hover-card-pop');
  if (!pop || !GAME_DATA.cards[cardId] || !anchorEl) return;
  const linked = cloneCard(cardId);
  pop.innerHTML = `<div style="font-size:0.78rem;font-weight:800;color:#fca5a5;">🃏 ${label}</div>`;
  pop.appendChild(buildCardElement(linked, null, true, -1, false, null, true));
  pop.classList.add('show');
  const r = anchorEl.getBoundingClientRect();
  const pw = 186, ph = 258;
  let left = r.right + 12;
  if (left + pw > window.innerWidth - 10) left = r.left - pw - 12;
  if (left < 10) left = 10;
  let top = Math.max(52, Math.min(r.top - 24, window.innerHeight - ph - 14));
  pop.style.left = left + 'px';
  pop.style.top = top + 'px';
}

const cardsAwaitingTextFit = new Set();
let cardTextFitQueued = false;

function queueCardTextFit(card) {
  cardsAwaitingTextFit.add(card);
  if (cardTextFitQueued) return;
  cardTextFitQueued = true;
  requestAnimationFrame(() => {
    cardTextFitQueued = false;
    const cards = [...cardsAwaitingTextFit].filter(el => el.isConnected && el.offsetWidth > 0);
    cardsAwaitingTextFit.clear();
    for (const el of cards) {
      el.querySelector('.card-body-text').style.removeProperty('font-size');
      el.querySelector('.card-art-frame').style.removeProperty('height');
      el.querySelector('.card-body-box').classList.remove('card-text-scroll');
    }
    cards.forEach(fitCardText);
  });
}

const _cardFitCache = new Map();
function fitCardText(card) {
  const art = card.querySelector('.card-art-frame');
  const body = card.querySelector('.card-body-box');
  const text = card.querySelector('.card-body-text');
  if (!art || !body || !text) return;
  const fitKey = (card.dataset.cardFitKey || text.textContent.length) + '@' + card.offsetWidth + 'x' + card.offsetHeight;
  const cached = _cardFitCache.get(fitKey);
  if (cached) {
    if (cached.artH) art.style.height = cached.artH;
    if (cached.fontSize) text.style.fontSize = cached.fontSize;
    body.classList.toggle('card-text-scroll', cached.scroll);
    return;
  }
  const style = getComputedStyle(body);
  const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
  const overflow = () => text.offsetHeight + padding - body.clientHeight;
  if (overflow() <= 0.5) {
    _cardFitCache.set(fitKey, { artH: '', fontSize: '', scroll: false });
    return;
  }

  // 長文優先讓插畫挪出空間，僅在仍放不下時微調文字大小。
  const artHeight = art.offsetHeight;
  const artH = `${Math.max(Math.round(artHeight * 0.65), artHeight - Math.ceil(overflow()))}px`;
  art.style.height = artH;
  let size = parseFloat(getComputedStyle(text).fontSize);
  const minSize = Math.max(7, size * 0.8);
  let fontSize = '';
  while (overflow() > 0.5 && size > minSize) {
    size = Math.max(minSize, size - 0.5);
    fontSize = `${size}px`;
    text.style.fontSize = fontSize;
  }
  const scroll = overflow() > 0.5;
  body.classList.toggle('card-text-scroll', scroll);
  if (_cardFitCache.size > 400) _cardFitCache.clear();
  _cardFitCache.set(fitKey, { artH, fontSize, scroll });
}

function buildCardElement(c, onClickFn, staticMode = false, handIdx = -1, liveMode = false, targetEnemy = null, suppressLinked = false) {
  const playable = staticMode || (G && G.combat && !cardPlayBlockReason(c, G.combat) && c.cost <= G.combat.energy);
  const colorCls = c.type === 'curse' ? 'c-curse'
    : c.type === 'status' ? 'c-status'
    : c.hero === 'DES' ? 'c-des'
    : c.hero === '3DES' ? 'c-3des'
    : c.hero === 'AES' ? 'c-aes' : 'c-neutral';
  const rarCls = 'r-' + (c.rarity || 'common');
  const typeZh = { attack: '攻擊', skill: '技能', power: '能力', status: '狀態', curse: '詛咒' }[c.type] || '技能';
  const bodyHtml = formatCardDescDynamic(c, targetEnemy, !staticMode || liveMode);

  const div = document.createElement('div');
  div.className = `sts-card ${colorCls} ${rarCls}`
    + (staticMode ? ' sts-card-static' : '')
    + (playable ? ' playable' : ' unplayable')
    + (c.upgraded ? ' card-upgraded' : '')
    + (c._justDrawn ? ' card-entering' : '');
  div.dataset.uid = c.uid || '';
  div.dataset.handIdx = String(handIdx);
  div.dataset.bodyHtml = bodyHtml;
  div.dataset.cardFitKey = `${c.id}${c.upgraded ? '+' : ''}:${bodyHtml.length}`;
  div.innerHTML = `
    <div class="card-orb">${isCardUnplayable(c) ? '✕' : c.cost}</div>
    <div class="card-banner">${c.name}</div>
    <div class="card-art-frame">
      <div class="card-art-clip">${getCardArtSVG(c.art)}</div>
      <span class="card-type-pill">${typeZh}</span>
    </div>
    <div class="card-body-box"><div class="card-body-text">${bodyHtml}</div></div>
  `;
  if (!suppressLinked && CARD_LINKED_PREVIEW[c.special]) {
    const meta = CARD_LINKED_PREVIEW[c.special];
    div.addEventListener('mouseenter', () => {
      if (!activeDrag) showLinkedCardPreview(meta.cardId, meta.label, div);
    });
    div.addEventListener('mouseleave', () => hideEventCardHoverPreview());
  }
  if (staticMode) {
    if (onClickFn) div.onclick = onClickFn;
  } else if (handIdx >= 0) {
    div.addEventListener('pointerdown', ev => beginCardDrag(ev, Number(div.dataset.handIdx), div));
  }
  queueCardTextFit(div);
  return div;
}

function renderCombat() {
  if (!G || !G.combat) return;
  const C = G.combat;
  const stage = document.getElementById('battle-stage');
  const flankSurvivors = C.enemies.filter(e => e.flank && e.hp > 0);
  stage.classList.toggle('flank-layout', !!C.facingFlank);
  stage.classList.toggle('facing-left', flankSurvivors.length === 2
    ? C.facingFlank === 'left' : flankSurvivors[0]?.flank === 'left');

  const pet = document.getElementById('combat-pet');
  pet.hidden = !C.pet;
  if (C.pet) {
    if (!document.getElementById('pet-sprite').firstChild) document.getElementById('pet-sprite').innerHTML = getEnemySpriteSVG('black_poodle');
    const petSig = `${C.pet.hp}/${C.pet.maxHp}/${C.pet.damage}`;
    if (pet.dataset.sig !== petSig) {
      pet.dataset.sig = petSig;
      pet.classList.toggle('pet-defeated', C.pet.hp === 0);
      document.getElementById('pet-intent').innerHTML = C.pet.hp ? `${getIntentSVG({ cat: 'attack' })} ${C.pet.damage}` : '';
      document.getElementById('pet-health').textContent = `黑貴賓 ♥ ${C.pet.hp}/${C.pet.maxHp}`;
    }
  }
  const hpWrap = document.getElementById('hero-hp-wrap');
  const hpFill = document.getElementById('hero-hp-fill');
  const hpBlkShield = document.getElementById('hero-block-shield');
  const hpBlkVal = document.getElementById('hero-block-val');
  if (hpWrap) hpWrap.classList.toggle('has-block', C.block > 0);
  hpFill.style.width = `${(G.hp / G.maxHp) * 100}%`;
  hpFill.classList.toggle('shielded', C.block > 0);
  document.getElementById('hero-hp-txt').textContent = `${G.hp}/${G.maxHp}`;
  if (hpBlkShield && hpBlkVal) {
    hpBlkShield.classList.toggle('show', C.block > 0);
    hpBlkVal.textContent = C.block;
    if (!hpBlkShield.dataset.bound) {
      hpBlkShield.dataset.bound = '1';
      hpBlkShield.onmouseenter = (ev) => {
        ev.stopPropagation();
        if (activeDrag || !G?.combat || G.combat.block <= 0) return;
        const pop = document.getElementById('sts-info-popup');
        pop.innerHTML = `<div class="sts-tip-card"><div class="sts-tip-title"><span>格擋</span><span>🛡️</span></div><div class="sts-tip-body">可抵擋即將到來的 <span class="hl-b">${G.combat.block}</span> 點攻擊傷害。</div></div>`;
        positionInfoPopup(hpBlkShield.getBoundingClientRect());
      };
      hpBlkShield.onmouseleave = hideInfoPopup;
    }
  }

  const heroUnitEl = document.getElementById('hero-unit');
  if (heroUnitEl) {
    heroUnitEl.classList.toggle('is-intangible', C.intangible > 0);
    if (!heroUnitEl.dataset.bound) {
      heroUnitEl.dataset.bound = '1';
      heroUnitEl.onmouseenter = () => showHeroHoverInfo(heroUnitEl, false);
      heroUnitEl.onmouseleave = () => { if (!activeDrag) hideInfoPopup(); };
    }
  }

  const dreadDomBadge = (G.dreadMode && (G.act === 2 || C.kind !== 'boss')) ? getActiveDreadDominion() : null;
  const hb = document.getElementById('hero-badges');
  const hbSig = [
    flankSurvivors.length === 2 ? C.facingFlank : '',
    C.intangible, C.vuln, C.weak, C.frail, C.nextAtkBonus, C.bonusStr, C.artifact, C.dexterity, C.poison,
    dreadDomBadge ? dreadDomBadge.id : '',
    C.powerRetain, C.powerAes, C.powerDesMirror, C.powerDesFlow, C.powerDesBlade, C.powerDesExhaust,
    C.powerDesOverload, C.powerDesOverloadBlock, C.powerTdesEternal, C.powerTdesExploitWeakness, C.powerTdesVoid, C.powerTdesDraw, C.powerAesMana, C.powerAesArch,
    C.powerDesParity, C.powerTdesGate, C.powerAesInverse,
    C.forcedSort, C.drawLocked, C.powerExhaustDraw, C.powerExhaustBlock, C.barricade, C.powerBlockDamage
  ].join('|');
  if (hb.dataset.sig !== hbSig) {
    hb.dataset.sig = hbSig;
    hb.innerHTML = '';
    const hbFrag = document.createDocumentFragment();
    if (flankSurvivors.length === 2) {
      hbFrag.appendChild(createStatusBadge('mb-vuln', 'back_attack', C.facingFlank === 'left' ? '←' : '→', '背對', '↔',
        '指定敵人施放卡牌或投擲藥水即可轉向。從背後受到的攻擊傷害提高 50%。擊倒其中一手後解除。'));
    }
    if (C.intangible > 0) hbFrag.appendChild(createStatusBadge('mb-ghost', 'intangible', `${C.intangible}`, '無實體', '👻', `當前回合受到的所有傷害均降為 <span class="hl-b">1</span>（剩餘 <span class="hl-b">${C.intangible}</span> 回合，回合結束減少 1 層）。`));
    if (C.vuln > 0) hbFrag.appendChild(createStatusBadge('mb-vuln', 'vuln', `${C.vuln}`, '易傷', '💥', playerVulnerabilityDescription(C.vuln)));
    if (C.weak > 0) hbFrag.appendChild(createStatusBadge('mb-weak', 'weak', `${C.weak}`, '虛弱', '🌀', `你造成的攻擊傷害減少 <span class="hl-b">25%</span>（剩餘 <span class="hl-b">${C.weak}</span> 回合）。`));
    if (C.frail > 0) hbFrag.appendChild(createStatusBadge('mb-frail', 'frail', `${C.frail}`, '脆弱', '💔', `從卡牌獲得的格擋減少 <span class="hl-b">25%</span>（剩餘 <span class="hl-b">${C.frail}</span> 回合）。`));
    if (C.nextAtkBonus > 0) hbFrag.appendChild(createStatusBadge('mb-mech', 'next_atk', `+${C.nextAtkBonus}`, '蓄力增傷', '⚡', `本回合下一張攻擊牌傷害額外 <span class="hl-b">+${C.nextAtkBonus}</span>。`));
    if (C.bonusStr) hbFrag.appendChild(createStatusBadge('mb-mech', 'str', C.bonusStr > 0 ? `+${C.bonusStr}` : String(C.bonusStr), '力量', '💪', strengthDescription(C.bonusStr)));
    if (C.artifact > 0) hbFrag.appendChild(createStatusBadge('mb-mech', 'artifact', `${C.artifact}`, '人工製品', '⚙️', `可抵禦接下來 <span class="hl-b">${C.artifact}</span> 次負面狀態。`));
    if (C.dexterity > 0) hbFrag.appendChild(createStatusBadge('mb-blk', 'block', `+${C.dexterity}`, '敏捷', '🛡️', `卡牌的格擋增加 ${C.dexterity} 點。`));
    if (C.poison > 0) hbFrag.appendChild(createStatusBadge('mb-poison', 'poison', `${C.poison}`, '侵蝕', '🧪', `回合開始時受到 ${C.poison} 點穿透傷害，隨後減少 1 層。`));
    if (dreadDomBadge) {
      hbFrag.appendChild(createStatusBadge('mb-crack', 'crack', '👁', dreadDomBadge.name, '👁️', dreadDomBadge.desc));
    }
    if (C.powerRetain > 0) hbFrag.appendChild(createStatusBadge('mb-mech', 'power_retain', `${C.powerRetain * 12}`, '固守壁壘', '🔒', `回合結束時最多保留 <span class="hl-b">${C.powerRetain * 12}</span> 點格擋至下回合。`));
    if (C.powerAes > 0) hbFrag.appendChild(createStatusBadge('mb-mech', 'power_aes', `+${C.powerAes}`, '矩陣增幅', '💠', `每次 AES Round 爆發額外造成 <span class="hl-b">+${C.powerAes}</span> 全體傷害。`));
    if (C.powerDesMirror > 0) hbFrag.appendChild(createStatusBadge('mb-mech', 'power_mirror', C.powerDesMirror > 1 ? `${C.powerDesMirror}` : '', '雙態過載', '🔥', `每次切換 L/R 姿態獲 <span class="hl-b">${C.powerDesMirror * 2}</span> 格擋並對隨機敵人觸發 <span class="hl-b">${C.powerDesMirror}</span> 次 2 點傷害。`));
    if (C.powerDesFlow > 0) hbFrag.appendChild(createStatusBadge('mb-mech', 'power_flow', `+${C.powerDesFlow}`, '流轉架勢', '⚡', `每回合第一次換位時，抽 ${C.powerDesFlow} 張牌。`));
    if (C.powerDesBlade > 0) hbFrag.appendChild(createStatusBadge('mb-mech', 'power_blade', `+${C.powerDesBlade}`, '劍聖架勢', '⚔️', `每回合開始時獲 ${C.powerDesBlade} 點力量，並切至 L 態。`));
    if (C.powerDesExhaust > 0) hbFrag.appendChild(createStatusBadge('mb-blk', 'power_blk', `${C.powerDesExhaust}`, '校驗巡防', '🛡️', `每回合前兩次消耗各獲 ${C.powerDesExhaust * 3} 點格擋並抽 ${C.powerDesExhaust} 張牌。`));
    if (C.forcedSort > 0) hbFrag.appendChild(createStatusBadge('mb-weak', 'weak', '1', '強制整理', '☣️', '本回合只能打出一張牌。'));
    if (C.drawLocked) hbFrag.appendChild(createStatusBadge('mb-mech', 'draw_locked', '', '戰鬥專注', '⊘', '本回合不可再抽牌。'));
    if (C.powerExhaustDraw > 0) hbFrag.appendChild(createStatusBadge('mb-mech', 'power_eternal', C.powerExhaustDraw, '通曉萬物', '📖', '每當你消耗一張牌，抽 ' + C.powerExhaustDraw + ' 張牌。'));
    if (C.powerExhaustBlock > 0) hbFrag.appendChild(createStatusBadge('mb-mech', 'invincible', C.powerExhaustBlock, '無懼疼痛', '🛡️', '每當你消耗一張牌，獲得 ' + C.powerExhaustBlock + ' 點格擋。'));
    if (C.barricade) hbFrag.appendChild(createStatusBadge('mb-mech', 'invincible', '', '壁壘', '🛡️', '你的格擋不再隨回合切換消失。'));
    if (C.powerBlockDamage > 0) hbFrag.appendChild(createStatusBadge('mb-mech', 'power_eternal', C.powerBlockDamage, '「擋」的力量', '⚔️', '每次獲得格擋，對隨機敵人造成 ' + C.powerBlockDamage + ' 點傷害。'));
    if (C.powerDesOverload) hbFrag.appendChild(createStatusBadge('mb-mech', 'overload', String(C.powerDesOverload), '超負荷', '⚡', `每對敵人施加易傷時，抽 ${C.powerDesOverload} 張牌並獲得 ${C.powerDesOverloadBlock} 點格擋。`));
    if (C.powerTdesExploitWeakness > 0) hbFrag.appendChild(createStatusBadge('mb-mech', 'exploit_weakness', `+${C.powerTdesExploitWeakness * 50}%`, '趁勢欺人', '✦', `虛弱的敵人受到的傷害增加 ${C.powerTdesExploitWeakness * 50}%。`));
    if (C.powerTdesEternal > 0) hbFrag.appendChild(createStatusBadge('mb-mech', 'power_eternal', C.powerTdesEternal > 1 ? `${C.powerTdesEternal}` : '', '不滅核心', '💜', `每打出 1 張牌，獲得 ${C.powerTdesEternal} 點格擋。`));
    if (C.powerTdesVoid > 0) hbFrag.appendChild(createStatusBadge('mb-weak', 'power_void', `${C.powerTdesVoid}`, '虛無共鳴', '✨', `每當有牌進入消耗堆（含虛無），獲得 <span class="hl-b">${C.powerTdesVoid}</span> 格擋並對隨機敵人造成 <span class="hl-b">${C.powerTdesVoid}</span> 傷害。`));
    if (C.powerTdesDraw > 0) hbFrag.appendChild(createStatusBadge('mb-weak', 'power_draw', `${C.powerTdesDraw}`, '灰燼汲取', '🃏', `每回合前兩張牌進入消耗堆時，各額外抽 ${C.powerTdesDraw} 張牌。`));
    if (C.powerAesMana > 0) hbFrag.appendChild(createStatusBadge('mb-blk', 'power_mana', `+${C.powerAesMana}`, '魔力回流', '💠', `每次觸發 AES 爆發時，額外獲得 <span class="hl-b">${C.powerAesMana}</span> 點能量。`));
    if (C.powerAesArch > 0) hbFrag.appendChild(createStatusBadge('mb-blk', 'power_arch', `${C.powerAesArch}`, '矩陣主宰', '🌟', `每回合開始自動點亮 <span class="hl-b">${C.powerAesArch}</span> 個矩陣步驟並獲 <span class="hl-b">${C.powerAesArch * 3}</span> 格擋。`));
    if (C.powerDesParity > 0) hbFrag.appendChild(createStatusBadge('mb-blk', 'power_retain', `${C.powerDesParity * 16}`, '終輪護陣', '🛡️', `每回合保留最多 ${C.powerDesParity * 16} 點格擋。第二次換位時獲得 ${C.powerDesParity * 7} 點格擋。`));
    if (C.powerTdesGate > 0) hbFrag.appendChild(createStatusBadge('mb-weak', 'power_retain', `${C.powerTdesGate}`, '三重鑄門', '🔒', `在 D 態開始回合時，獲得 ${C.powerTdesGate * 5} 點格擋並額外抽 ${C.powerTdesGate} 張牌。`));
    if (C.powerAesInverse > 0) hbFrag.appendChild(createStatusBadge('mb-blk', 'power_aes', `${C.powerAesInverse}`, '逆矩陣封存', '💠', `每回合首次點亮新的矩陣步驟時，獲得 ${C.powerAesInverse} 點格擋。`));
    hb.appendChild(hbFrag);
  }

  const mb = document.getElementById('hero-mech-bar');
  const mbSig = G.hero.id === 'DES' ? `DES:${C.desStance}`
    : G.hero.id === '3DES' ? `3DES:${C.tdesStage}:${C.tdesHealed}:${C.powerTdesEternal}`
    : `AES:${C.isFinalAes ? 1 : 0}:${C.aesSteps.map(b => b ? 1 : 0).join('')}`;
  if (mb.dataset.sig !== mbSig) {
    mb.dataset.sig = mbSig;
    if (G.hero.id === 'DES') {
      mb.innerHTML = `<span class="mech-pip ${C.desStance==='L'?'on-des':''}" style="cursor:help;" title="L 態：攻擊傷害 +2；打出攻擊牌後自動切至 R 態">L 攻+2</span>
                      <span class="mech-pip ${C.desStance==='R'?'on-des':''}" style="cursor:help;" title="R 態：格擋值 +2；打出技能牌後自動切至 L 態">R 盾+2</span>`;
      mb.onmouseenter = () => {
        if (activeDrag) return;
        const pop = document.getElementById('sts-info-popup');
        pop.innerHTML = `
          <div class="sts-tip-card">
            <div class="sts-tip-title"><span>DES 雙態流轉</span><span>⚔️</span></div>
            <div class="sts-tip-body">
              <span class="hl-y">L 態</span>：攻擊牌傷害 <span class="hl-b">+2</span>；打出攻擊牌後自動切至 <span class="hl-y">R 態</span>。<br>
              <span class="hl-y">R 態</span>：格擋牌格擋 <span class="hl-b">+2</span>；打出技能牌後自動切至 <span class="hl-y">L 態</span>。<br>
              <span style="color:#94a3b8;font-size:0.82rem;">（具備反轉或強制切換效果的控態牌會優先覆蓋預設切換）</span>
            </div>
          </div>`;
        positionInfoPopup(mb.getBoundingClientRect());
      };
      mb.onmouseleave = hideInfoPopup;
    } else if (G.hero.id === '3DES') {
      const lbl = ['E①', 'D', 'E②'];
      mb.innerHTML = lbl.map((t, i) => `<span class="mech-pip ${C.tdesStage===i?'on-tdes':''}" style="cursor:help;">${t}</span>`).join('');
      mb.onmouseenter = () => {
        if (activeDrag) return;
        const pop = document.getElementById('sts-info-popup');
        pop.innerHTML = '<div class="sts-tip-card"><div class="sts-tip-title">3DES · E-D-E 循環</div>' +
          '<div class="sts-tip-body">' + GAME_DATA.relics.rel_ede.desc + '</div></div>';
        positionInfoPopup(mb.getBoundingClientRect());
      };
      mb.onmouseleave = hideInfoPopup;
    } else {
      mb.onmouseenter = null; mb.onmouseleave = null;
      const lbl = ['Sub', 'Shift', 'Mix', 'Key'];
      mb.innerHTML = lbl.map((t, i) => {
        const sk = (C.isFinalAes && i === 2);
        return `<span class="mech-pip ${sk?'skip':(C.aesSteps[i]?'on-aes':'')}">${t}</span>`;
      }).join('');
    }
  }

  // 敵人 DOM 原地復用（僅開戰或切換敵群時重建 SVG，避免每次受擊重繪精靈圖）
  const ew = document.getElementById('enemies-wrap');
  const stageEl = document.getElementById('battle-stage');
  const hasMulti3 = !C.facingFlank && C.enemies.length >= 3;
  if (ew) ew.classList.toggle('multi-3', hasMulti3);
  if (stageEl) stageEl.classList.toggle('has-multi-3', hasMulti3);
  const enemyIdsKey = C.enemies.map(e => e.uid).join(',');
  if (ew.dataset.uids !== enemyIdsKey) {
    ew.dataset.uids = enemyIdsKey;
    ew.innerHTML = '';
    C.enemies.forEach((e, eIdx) => {
      const u = document.createElement('div');
      u.id = 'enemy-' + e.uid;
      if (e.flank) u.dataset.flank = e.flank;
      u.className = 'enemy-unit'
        + (e.id === 'en_final_boss' ? ' is-final-boss' : '')
        + (e.id === 'en_primordial_wang' ? ' is-primordial-wang' : '');
      u.innerHTML = `
        <div class="enemy-intent"></div>
        ${e.id === 'en_final_boss' ? `<div class="lee-combat-art">
          ${getEnemySpriteSVG('boss_final', false)}
          <img class="lee-portrait-original" src="${LEE_ORIGINAL_PORTRAIT}" alt="">
          <img class="lee-portrait-awakened" alt="">
        </div>` : e.id === 'en_primordial_wang' ? `<div class="wang-primordial-art">
          <div class="wang-primordial-ring-outer"></div>
          <div class="wang-primordial-ring-inner"></div>
          <div class="wang-primordial-glow"></div>
          <div class="wang-primordial-portrait">
            <img class="wang-primordial-glitch-r" src="${WANG_FORM2_PORTRAIT}" alt="">
            <img class="wang-primordial-glitch-c" src="${WANG_FORM2_PORTRAIT}" alt="">
            <img class="wang-primordial-main" src="${WANG_FORM2_PORTRAIT}" alt="原初之王:王條悟">
          </div>
          <canvas class="wang-primordial-canvas"></canvas>
        </div>` : getEnemySpriteSVG(e.art)}
        <div class="unit-name">${e.name}</div>
        <div class="unit-hp-wrap">
          <div class="unit-hp-track">
            <div class="unit-hp-fill"></div>
            <div class="unit-hp-txt"></div>
          </div>
          <div class="hp-block-shield">
            <svg viewBox="0 0 28 30" aria-hidden="true">
              <path d="M14 2 L25 6 V15.5 C25 21.5 20 26 14 28.2 C8 26 3 21.5 3 15.5 V6 Z" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="2" stroke-linejoin="round"/>
            </svg>
            <span class="hp-block-val">0</span>
          </div>
        </div>
        <div class="unit-badges"></div>
      `;
      const portrait = u.querySelector('.lee-portrait-awakened');
      if (portrait) {
        portrait.addEventListener('load', () => portrait.parentElement.classList.add('awakened-portrait-ready'), { once: true });
        portrait.src = LEE_AWAKENED_PORTRAIT;
      }
      const wangCanvas = u.querySelector('.wang-primordial-canvas');
      if (wangCanvas) startWangBossAuraLoop(wangCanvas);
      u.addEventListener('mouseenter', () => {
        const cur = G?.combat?.enemies[eIdx];
        if (isEnemyTargetable(cur)) showEnemyHoverInfo(cur, u);
      });
      u.addEventListener('mouseleave', () => hideInfoPopup());
      ew.appendChild(u);
    });
  }

  C.enemies.forEach((e) => {
    const u = document.getElementById('enemy-' + e.uid);
    if (!u) return;
    const intentEl = u.querySelector('.enemy-intent');
    const hpWrapEl = u.querySelector('.unit-hp-wrap');
    const eb = u.querySelector('.unit-badges');
    if (e.hp <= 0 && !e.coreBurstTurn) {
      if (!u.classList.contains('enemy-dead')) {
        u.className = 'enemy-unit enemy-dead';
        u.setAttribute('aria-hidden', 'true');
        if (intentEl) { intentEl.className = 'enemy-intent'; intentEl.innerHTML = ''; intentEl.dataset.sig = ''; }
        if (hpWrapEl) hpWrapEl.style.visibility = 'hidden';
        if (eb) { eb.innerHTML = ''; eb.dataset.sig = ''; }
      }
      return;
    }
    u.classList.remove('enemy-dead');
    u.removeAttribute('aria-hidden');
    u.classList.toggle('lee-awakened', e.art === 'boss_final_awakened');
    u.classList.toggle('wang-intro-hidden', !!e._introHidden);
    u.classList.toggle('is-intangible', e.intangible > 0 || !!e.coreBurstTurn);
    u.classList.toggle('potion-targetable', pendingPotionSlot !== null && isEnemyTargetable(e));
    if (hpWrapEl) hpWrapEl.style.visibility = '';

    let intentLabel = e.intent.label;
    if (e.intent.cat === 'attack') {
      const strengthGain = getEnemyAttackStrengthGain(e);
      const dmgTxt = formatEnemyAttackHits(getEnemyAttackHits(e, C));
      const skillPrefix = ((e.id === 'en_primordial_wang' || e.intent.automatonDischarge) && e.intent.skillName) ? `${e.intent.skillName} ` : '';
      intentLabel = skillPrefix + dmgTxt
        + (e.intent.poodleRoar ? ' · 低吼' : '')
        + (e.intent.blk ? ` · 盾+${e.intent.blk}` : '')
        + (strengthGain ? ' · 力量 +' + strengthGain : '')
        + (e.intent.allAllyStr ? ` · 全體力+${e.intent.allAllyStr}` : '');
    } else if (e.intent.cat === 'sleep') {
      intentLabel = e.intent.label || '沉睡';
    } else if (e.intent.cat === 'buff') {
      intentLabel = e.intent.buffIntangible > 0 ? '無實體'
        : (e.intent.label || `+${e.intent.buffStr}`);
    } else if (e.intent.cat === 'debuff') {
      intentLabel = e.intent.specialLeeChallenger ? '挑戰者' : (e.intent.label && e.intent.label !== '干擾' ? e.intent.label : e.intent.forcedSort ? e.intent.skillName : '');
    }
    if (e.intent.gainIntangible) intentLabel += ' · 無實體 +1';
    if (e.intent.coreGrowth) intentLabel += (intentLabel ? ' · ' : '') + `核心 +${e.intent.coreGrowth}`;
    const burstCountdown = e.coreBurstTurn ? Math.max(1, e.coreBurstTurn - C.turnNum + 1) : 0;
    if (burstCountdown) intentLabel = `自爆 ${e.coreProtocol} · 倒數 ${burstCountdown}`;
    const intentSig = `${e.intent.cat}|${intentLabel}|${e.intent.nuke ? 1 : 0}`;
    if (intentEl && intentEl.dataset.sig !== intentSig) {
      intentEl.dataset.sig = intentSig;
      intentEl.className = `enemy-intent intent-${e.intent.cat}`;
      intentEl.innerHTML = `${getIntentSVG(e.intent)}${intentLabel ? `<span class="intent-val">${intentLabel}</span>` : ''}`;
    }

    if (hpWrapEl) {
      hpWrapEl.classList.toggle('has-block', e.block > 0);
      const fill = hpWrapEl.querySelector('.unit-hp-fill');
      const txt = hpWrapEl.querySelector('.unit-hp-txt');
      const blkSh = hpWrapEl.querySelector('.hp-block-shield');
      const blkVal = hpWrapEl.querySelector('.hp-block-val');
      if (fill) {
        fill.style.width = `${(e.hp / e.maxHp) * 100}%`;
        fill.classList.toggle('shielded', e.block > 0);
      }
      if (txt) txt.textContent = `${e.hp}/${e.maxHp}`;
      if (blkSh) blkSh.classList.toggle('show', e.block > 0);
      if (blkVal) blkVal.textContent = e.block;
    }

    const backAtk = isBackAttack(e, C);
    const bruteRemaining = Number.isFinite(e.bruteDamage) ? e.bruteThreshold - e.bruteDamage : null;
    const inqScaleCount = e.behavior === 'hc_boss_inquisitor' ? C.playedThisTurn : -1;
    const ebSig = `${bruteRemaining}|${e.coreProtocol ?? ''}|${burstCountdown}|${backAtk ? 1 : 0}|${e.intangible}|${e.artifact}|${e.vuln}|${e.weak}|${e.poison}|${e.str}|${e.bruteForce || 0}|${e.invincibleCap > 0 ? e.invincibleLeft : -1}|${e.hasImprint ? (e.imprint || 0) : -1}|${e.stolenGold || 0}|${e._pendulumBroken ? 1 : 0}|${e._eclipseAwakened ? 1 : 0}|${e.clockCharge ?? -1}|${inqScaleCount}|${e._inquisitorBrokenThisTurn ? 1 : 0}`;
    if (eb && eb.dataset.sig !== ebSig) {
      eb.dataset.sig = ebSig;
      eb.innerHTML = '';
      const ebFrag = document.createDocumentFragment();
      if (backAtk) ebFrag.appendChild(createStatusBadge('mb-vuln', 'back_attack', '+50%', '背襲', '↔', '此敵人從背後攻擊，傷害提高 50%。'));
      if (e.hasImprint) ebFrag.appendChild(createStatusBadge('mb-vuln', 'imprint', `${(e.imprint || 0) * 10}%`, '刻印', '🎯', `你本回合每打出 1 張牌，明文獵手受到的傷害增加 <span class="hl-b">10%</span>（目前 <span class="hl-r">+${(e.imprint || 0) * 10}%</span>，回合結束後清零）。`));
      if (e.invincibleCap > 0) ebFrag.appendChild(createStatusBadge('mb-mech', 'invincible', `${Math.max(0, e.invincibleLeft)}`, '終焉鎖界', '🛡️', `此敵人每回合最多承受 <span class="hl-b">${e.invincibleCap}</span> 點生命傷害（本回合剩餘 <span class="hl-y">${Math.max(0, e.invincibleLeft)}</span> 點）。`));
      if (e.intangible > 0) ebFrag.appendChild(createStatusBadge('mb-ghost', 'intangible', `${e.intangible}`, '無實體', '👻', `此敵人當前回合受到的所有傷害均降為 <span class="hl-b">1</span>（剩餘 <span class="hl-b">${e.intangible}</span> 回合，回合結束減少 1 層）。`));
      if (e.artifact > 0) ebFrag.appendChild(createStatusBadge('mb-mech', 'artifact', `${e.artifact}`, '人工製品', '⚙️', `此敵人可抵禦接下來 <span class="hl-b">${e.artifact}</span> 次負面狀態。`));
      if (e.vuln > 0) ebFrag.appendChild(createStatusBadge('mb-vuln', 'vuln', `${e.vuln}`, '易傷', '💥', `此敵人受到的攻擊傷害增加 <span class="hl-b">50%</span>（剩餘 <span class="hl-b">${e.vuln}</span> 回合）。`));
      if (e.weak > 0) ebFrag.appendChild(createStatusBadge('mb-weak', 'weak', `${e.weak}`, '虛弱', '🌀', `此敵人造成的攻擊傷害減少 <span class="hl-b">25%</span>（剩餘 <span class="hl-b">${e.weak}</span> 回合）。`));
      if (e.poison > 0) ebFrag.appendChild(createStatusBadge('mb-poison', 'poison', `${e.poison}`, '侵蝕', '🧪', `行動前受到 ${e.poison} 點穿透傷害，隨後減少 1 層。`));
      if (bruteRemaining !== null) ebFrag.appendChild(createStatusBadge('mb-mech', 'crack', String(bruteRemaining), '暴力破解', '🔓',
        `還需承受 ${bruteRemaining} 點生命傷害才會眩暈。啟動後每次重擊增加力量。`));
      if (e.coreProtocol !== undefined) ebFrag.appendChild(createStatusBadge('mb-mech', 'core_protocol', String(e.coreProtocol), '核心協議', '🌩️',
        burstCountdown ? `核心處於無敵狀態，還有 ${burstCountdown} 個敵方回合自爆。` : '生命歸零後進入無敵，在第二個敵方回合依此數值造成自爆傷害。'));
      if (e.behavior === 'black_poodle') ebFrag.appendChild(createStatusBadge('mb-mech', 'pugnacious', '', '好戰', '🐾', '每次受到攻擊時，獲得 1 點力量。'));
      if (e.behavior === 'hc_knight') ebFrag.appendChild(createStatusBadge('mb-mech', 'hc_armor', '+3', '明文鋼鎧', '🛡️', '每回合首次受到攻擊時獲得 3 點格擋。'));
      if (e.stolenGold > 0) ebFrag.appendChild(createStatusBadge('mb-mech', 'stolen', `${e.stolenGold}G`, '竊金', '💰', `已偷走你的 ${e.stolenGold} 金幣，擊殺即可全額奪回！`));
      if (e.id && e.id.startsWith('en_hc_council_')) ebFrag.appendChild(createStatusBadge('mb-mech', 'council', '誓約', '同盟誓約', '🤝', '任一議員陣亡時，其餘存活議員立即獲得 +1 力量與 6 點格擋。'));
      if (e.behavior === 'hc_sentinel') ebFrag.appendChild(createStatusBadge('mb-mech', 'pendulum', e._pendulumBroken ? '失衡' : '+1力', '鐘擺回響', '🔔', e._pendulumBroken ? '格擋已被擊破！本回合結束不會獲得被動力量。' : '回合結束時被動力量 +1；擊破其格擋可中斷本次成長並施加 1 層易傷！'));
      if (e.behavior === 'hc_puppeteer') ebFrag.appendChild(createStatusBadge('mb-mech', 'puppet_split', '×2', '殘絲傀儡', '🧵', '生命歸零時將分裂召喚 2 隻「失控木偶」（首回合眩暈）。'));
      if (e.behavior === 'hc_boss_inquisitor') ebFrag.appendChild(createStatusBadge('mb-mech', 'inquisitor', inqScaleCount >= 4 ? '滿額' : `${inqScaleCount}/4`, '明文天秤', '⚖️', '本回合前 4 張牌不受影響；第 5 張起每張使審判官獲 3 格擋。擊破審判官格擋可觸發【法典動搖】施加 1 層虛弱（每回合限 1 次）。'));
      if (typeof e.clockCharge === 'number') ebFrag.appendChild(createStatusBadge('mb-mech', 'clock_charge', `${e.clockCharge}/3`, '發條充能', '⚙️', '每次行動 +1 充能；滿 3 層時下回合釋放毀滅重擊「鐘塔大崩鳴」，隨後歸零並自陷 2 層易傷。'));
      if (e.id === 'en_hc_boss_twin_sun' || e.id === 'en_hc_boss_twin_moon') ebFrag.appendChild(createStatusBadge('mb-mech', 'eclipse', e._eclipseAwakened ? '覺醒' : '雙子', '日蝕共鳴', '🌗', e._eclipseAwakened ? '已觸發日蝕覺醒！' : '同伴陣亡時清除負面並獲得 +2 力量與 14 點格擋。'));
      if (e.str) ebFrag.appendChild(createStatusBadge('mb-mech', 'str', e.str > 0 ? `+${e.str}` : String(e.str), '力量', '💪', strengthDescription(e.str)));
      eb.appendChild(ebFrag);
    }
  });

  document.getElementById('energy-orb').textContent = `${C.energy}/${C.maxEnergy}`;
  document.getElementById('draw-count').textContent = C.drawPile.length;
  document.getElementById('discard-count').textContent = C.discardPile.length;
  document.getElementById('exhaust-count').textContent = C.exhaustPile.length;
  const exBtn = document.getElementById('btn-exhaust-pile');
  if (exBtn) exBtn.classList.toggle('has-cards', C.exhaustPile.length > 0);

  // 手牌 DOM 依 uid 原地復用（大幅消除抽牌、受擊、出牌時重複解析 SVG 與排版計算）
  const fan = document.getElementById('hand-fan');
  const existingMap = new Map();
  for (const child of Array.from(fan.children)) {
    if (child.dataset && child.dataset.uid) existingMap.set(child.dataset.uid, child);
  }
  const activeUids = new Set(C.hand.map(c => c.uid));
  for (const [uid, el] of existingMap.entries()) {
    if (!activeUids.has(uid)) el.remove();
  }
  C.hand.forEach((card, i) => {
    let el = existingMap.get(card.uid);
    if (!el) {
      el = buildCardElement(card, null, false, i);
      fan.appendChild(el);
    } else {
      el.dataset.handIdx = String(i);
      const playable = !cardPlayBlockReason(card, C) && card.cost <= C.energy;
      el.classList.toggle('playable', playable);
      el.classList.toggle('unplayable', !playable);
      el.classList.toggle('card-upgraded', !!card.upgraded);
      el.classList.toggle('card-entering', !!card._justDrawn);
      const orbEl = el.querySelector('.card-orb');
      const nextOrb = isCardUnplayable(card) ? '✕' : String(card.cost);
      if (orbEl && orbEl.textContent !== nextOrb) orbEl.textContent = nextOrb;
      const banEl = el.querySelector('.card-banner');
      if (banEl && banEl.textContent !== card.name) banEl.textContent = card.name;
      const bodyHtml = formatCardDescDynamic(card, null, true);
      if (el.dataset.bodyHtml !== bodyHtml) {
        el.dataset.bodyHtml = bodyHtml;
        el.dataset.cardFitKey = `${card.id}${card.upgraded ? '+' : ''}:${bodyHtml.length}`;
        const bodyTxt = el.querySelector('.card-body-text');
        if (bodyTxt) bodyTxt.innerHTML = bodyHtml;
        queueCardTextFit(el);
      }
      if (fan.children[i] !== el) fan.insertBefore(el, fan.children[i] || null);
    }
  });
  layoutHandFan();
  updateTopBar();
  if (G.tutorial) renderTutorialGuide();
}

function layoutHandFan() {
  const fan = document.getElementById('hand-fan');
  if (!fan) return;
  const cards = [...fan.children];
  const n = cards.length;
  if (n === 0) {
    fan.dataset.layout = '';
    return;
  }

  const vw = window.visualViewport ? window.visualViewport.width : window.innerWidth;
  const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  const layout = `${vw}|${vh}|${cards.map(el => el.dataset.uid).join(',')}`;
  if (fan.dataset.layout === layout) return;
  fan.dataset.layout = layout;
  const shortScreen = vh < 540;
  const sampleW = cards[0].offsetWidth || (shortScreen ? 108 : vw < 760 ? 108 : vw < 1200 ? 124 : 146);
  const sideReserve = shortScreen ? (vw >= 660 ? 216 : 188) : (vw < 760 ? 180 : (vw < 1200 ? 280 : 340));
  const availW = Math.max(210, vw - sideReserve);

  let overlap = (vw < 760 || shortScreen) ? -10 : -8;
  if (n > 1) {
    const neededStep = (availW - sampleW) / (n - 1);
    if (neededStep < sampleW + overlap) {
      overlap = Math.max(-(sampleW * (n >= 9 ? 0.7 : 0.54)), neededStep - sampleW);
    }
  }
  const totalSpan = sampleW + Math.max(0, n - 1) * (sampleW + overlap);
  const scale = totalSpan > availW ? Math.max(0.68, availW / totalSpan) : 1;
  const maxTilt = shortScreen ? 1.1 : (vw < 760 ? 1.5 : (vh < 720 ? 1.8 : 2.5));
  const dropK = shortScreen ? 0.45 : (vw < 760 ? 0.8 : (vh < 720 ? 1.0 : 1.7));
  const mid = (n - 1) / 2;

  cards.forEach((el, i) => {
    el.style.marginLeft = (i === 0 ? '0px' : `${overlap.toFixed(1)}px`);
    el.style.marginRight = '0px';
    const offset = i - mid;
    const angle = offset * maxTilt;
    const dropY = Math.abs(offset) * Math.abs(offset) * dropK;
    el.style.transform = `translate3d(0px, ${dropY.toFixed(1)}px, 0px) rotate(${angle.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
    el.style.zIndex = String(10 + i);
  });
}

// ==================== 9. 權重稀有度抽牌 +「好好搜刮！」捲軸 UI ====================
// 規則：職業獎勵池嚴格排除 starter(初始卡)、status(狀態卡) 與 NEUTRAL(無色卡)
function rollWeightedCards(heroId, count, weights, isBattleReward = false) {
  const basePool = availableCardTemplates().filter(c =>
    c.hero === heroId && c.hero !== 'NEUTRAL' &&
    c.rarity !== 'starter' && c.type !== 'status' && c.type !== 'curse'
  );
  const picked = [];
  const used = new Set();

  for (let i = 0; i < count; i++) {
    const r = Math.random() * 100;
    const rareChance = Math.max(0, weights.rare + (isBattleReward ? G.cardRareOffset : 0));
    const targetRarity = (r < rareChance) ? 'rare'
      : (r < rareChance + weights.uncommon) ? 'uncommon' : 'common';

    let candidates = basePool.filter(c => c.rarity === targetRarity && !used.has(c.id));
    if (candidates.length === 0) {
      candidates = basePool.filter(c => !used.has(c.id));
    }
    if (candidates.length === 0) break;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    used.add(chosen.id);
    picked.push(chosen.id);
    if (isBattleReward && chosen.rarity === 'rare') G.cardRareOffset = -5;
    if (isBattleReward && chosen.rarity === 'common') G.cardRareOffset = Math.min(40, G.cardRareOffset + 1);
  }
  return picked;
}

// 依指定卡牌類型（attack / skill / power）加權抽牌（供商店上排固定 2攻2技1能使用）
function rollWeightedCardsByType(heroId, cardType, count, weights) {
  const basePool = availableCardTemplates().filter(c =>
    c.hero === heroId && c.hero !== 'NEUTRAL' &&
    c.rarity !== 'starter' && c.type === cardType
  );
  const picked = [];
  const used = new Set();
  for (let i = 0; i < count; i++) {
    const r = Math.random() * 100;
    const targetRarity = (r < weights.rare) ? 'rare'
      : (r < weights.rare + weights.uncommon) ? 'uncommon' : 'common';
    let candidates = basePool.filter(c => c.rarity === targetRarity && !used.has(c.id));
    if (candidates.length === 0) candidates = basePool.filter(c => !used.has(c.id));
    if (candidates.length === 0) break;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    used.add(chosen.id);
    picked.push(chosen.id);
  }
  return picked;
}

// 無色卡（中立卡）專屬抽取：僅供商店與事件獎勵使用，絕不出現在戰鬥掉落
function rollColorlessCards(count, weights = { common: 30, uncommon: 45, rare: 25 }, rng = Math.random) {
  const basePool = availableCardTemplates().filter(c =>
    c.hero === 'NEUTRAL' && c.type !== 'status' && c.type !== 'curse' && c.rarity !== 'event'
  );
  const picked = [];
  const used = new Set();
  for (let i = 0; i < count; i++) {
    const r = rng() * 100;
    const targetRarity = (r < weights.rare) ? 'rare'
      : (r < weights.rare + weights.uncommon) ? 'uncommon' : 'common';
    let candidates = basePool.filter(c => c.rarity === targetRarity && !used.has(c.id));
    if (candidates.length === 0) candidates = basePool.filter(c => !used.has(c.id));
    if (candidates.length === 0) break;
    const chosen = candidates[Math.floor(rng() * candidates.length)];
    used.add(chosen.id);
    picked.push(chosen.id);
  }
  return picked;
}

function rollOfferedUpgrades(cardIds) {
  const chance = G.ascension >= 3 ? 0.03 : 0.05;
  return cardIds.filter(() => Math.random() < chance);
}

function makeOfferedCard(cardId, upgradedIds) {
  return prepareAcquiredCard(cloneCard(cardId, !!upgradedIds?.includes(cardId)));
}

function getCardShopPrice(c) {
  if (c.hero === 'NEUTRAL') {
    return c.rarity === 'rare' ? 135 : c.rarity === 'uncommon' ? 90 : 60;
  }
  return c.rarity === 'rare' ? 120 : c.rarity === 'uncommon' ? 75 : 45;
}

// 進階 Lv.3【貧乏】：普通戰金卡 5%→3%、精英戰金卡 20%→10%（商店亦同比下調）
function getAscAdjustedCardWeights(weights, kind = 'other') {
  if (!G || (G.ascension || 0) < 3 || !weights || !weights.rare) return weights;
  if (kind === 'normal') return { common: 67, uncommon: 30, rare: 3 };
  if (kind === 'elite') return { common: 45, uncommon: 45, rare: 10 };
  const newRare = Math.max(1, Math.floor(weights.rare * 0.5));
  const diff = weights.rare - newRare;
  if (weights.common > 0) {
    return { common: weights.common + diff, uncommon: weights.uncommon, rare: newRare };
  }
  return { common: 0, uncommon: weights.uncommon + diff, rare: newRare };
}

function winCombat() {
  if (G.tutorial) { finishTutorial(true); return; }
  const C = G.combat;
  G.battlesWon++;
  if (C.kind === 'elite') G.elitesDefeated = (G.elitesDefeated || 0) + 1;
  if (C.kind === 'boss' || C.kind === 'final_boss' || C.kind === 'primordial_boss') G.bossesDefeated = (G.bossesDefeated || 0) + 1;
  const emergencyHeal = G.relics.includes('rel_meat_bone') && G.hp <= G.maxHp * 0.5 ? 10 : 0;
  const victoryHeal = (G.relics.includes('rel_dh') ? 5 : 0) + (G.relics.includes('rel_ede') ? 5 : 0);
  G.hp = Math.min(G.maxHp, G.hp + emergencyHeal + victoryHeal);
  updateTopBar();

  if (C.kind === 'primordial_boss') { showPrimordialWangEnding(); return; }
  if (C.kind === 'final_boss') {
    if (G.endingMode) { openEndingPostLeeLoot(); return; }
    playLeeDreadEpilogue();
    return;
  }
  if (C.kind === 'boss') {
    // 進階 Lv.5【雙重 Boss】：首位首領陣亡後，立即連續迎戰第二位不同首領！
    if ((G.ascension || 0) >= 5 && (C.bossPhase || 1) === 1) {
      const room2 = createEncounterRoomData('boss', 2);
      saveFloorSnapshot('combat', room2);
      showFsToast(`🔥 進階 Lv.5 雙重 Boss！第二位首領【${room2.enemies[0].name}】緊接登場！`);
      startCombatFromSnapshot(room2);
      return;
    }
    finishFirstAct();
    return;
  }

  const pouchBonus = G.relics.includes('rel_coin_pouch') ? 12 : 0;
  let rawGoldAmt = (C.kind === 'elite' ? (35 + Math.floor(Math.random() * 16)) : (12 + Math.floor(Math.random() * 14))) + pouchBonus;
  if (G.relics.includes('rel_golden_idol')) rawGoldAmt = Math.round(rawGoldAmt * 1.25);
  const goldAmt = applyAscGoldGain(rawGoldAmt);
  const items = [{ id: 'gold', type: 'gold', amount: goldAmt, label: `${goldAmt} 金幣`, icon: '🪙' }];

  if (C.kind === 'elite') {
    const isPoodle = C.enemies.some(enemy => enemy.id === 'en_black_poodle');
    const got = isPoodle && !G.relics.includes('rel_black_poodle') ? GAME_DATA.relics.rel_black_poodle : rollRelicByRarity({ common: 30, uncommon: 45, rare: 25 });
    if (got) {
      markRelicsSeen([got.id]);
      items.push({ id: 'relic_' + got.id, type: 'relic', relicId: got.id, label: got.name, desc: got.desc, icon: got.icon });
    }
  }

  // 藥水戰利品動態掉落（起始 40%，未掉落 +10%，掉落 -10%）
  if (typeof G.potionChance !== 'number') G.potionChance = 40;
  if (Math.random() * 100 < G.potionChance) {
    const potWeights = (C.kind === 'elite')
      ? { common: 45, uncommon: 38, rare: 17 }
      : { common: 65, uncommon: 25, rare: 10 };
    const pot = rollPotionByRarity(potWeights);
    if (pot) {
      markPotionsSeen([pot.id]);
      items.push({ id: 'potion_' + pot.id, type: 'potion', potionId: pot.id, label: pot.name, desc: pot.desc });
      G.potionChance = Math.max(0, G.potionChance - 10);
    }
  } else {
    G.potionChance = Math.min(100, G.potionChance + 10);
  }

  // 普通戰：白 65% / 藍 30% / 金 5%（A3+ 金 3%）；精英戰：白 35% / 藍 45% / 金 20%（A3+ 金 10%）
  const baseWeights = (C.kind === 'elite')
    ? { common: 35, uncommon: 45, rare: 20 }
    : { common: 65, uncommon: 30, rare: 5 };
  const weights = getAscAdjustedCardWeights(baseWeights, C.kind === 'elite' ? 'elite' : 'normal');
  const picks = rollWeightedCards(G.hero.id, 3, weights, true);
  items.push({ id: 'cards', type: 'card_choice', cardIds: picks, upgradedIds: rollOfferedUpgrades(picks), label: '將 1 張卡牌加入牌組中', icon: '🃏' });

  openLootScreen({ title: '好好搜刮！', items, battle: true }, true);
}

function openEndingPostLeeLoot() {
  const items = [];
  // 3 瓶藥水獎勵
  for (let i = 0; i < 3; i++) {
    const pot = rollPotionByRarity({ common: 30, uncommon: 40, rare: 30 });
    if (pot) {
      markPotionsSeen([pot.id]);
      items.push({ id: `end_pot_${i}_${pot.id}`, type: 'potion', potionId: pot.id, label: pot.name, desc: pot.desc });
    }
  }
  // 3 個遺物獎勵（避免重複）
  const usedRelics = new Set(G.relics);
  for (let i = 0; i < 3; i++) {
    const pool = Object.values(GAME_DATA.relics).filter(r =>
      ['common', 'uncommon', 'rare'].includes(r.rarity) && !usedRelics.has(r.id)
    );
    if (pool.length === 0) break;
    const weights = { common: 25, uncommon: 40, rare: 35 };
    const rRoll = Math.random() * 100;
    const rar = rRoll < weights.rare ? 'rare' : (rRoll < weights.rare + weights.uncommon ? 'uncommon' : 'common');
    let cands = pool.filter(r => r.rarity === rar);
    if (cands.length === 0) cands = pool;
    const got = cands[Math.floor(Math.random() * cands.length)];
    usedRelics.add(got.id);
    markRelicsSeen([got.id]);
    items.push({ id: `end_rel_${i}_${got.id}`, type: 'relic', relicId: got.id, label: got.name, desc: got.desc, icon: got.icon });
  }
  // 4 個特殊升級卡牌自選獎勵（DES + 3DES 全職業金/藍/白卡池 ＋ 無色卡池）
  const allHeroCards = availableCardTemplates().filter(c =>
    (c.hero === 'DES' || c.hero === '3DES') && c.type !== 'status' && c.type !== 'curse'
  );
  const rareIds = allHeroCards.filter(c => c.rarity === 'rare').map(c => c.id);
  const uncommonIds = allHeroCards.filter(c => c.rarity === 'uncommon').map(c => c.id);
  const commonIds = allHeroCards.filter(c => c.rarity === 'common').map(c => c.id);
  const neutralIds = availableCardTemplates().filter(c =>
    c.hero === 'NEUTRAL' && c.type !== 'status' && c.type !== 'curse' && c.rarity !== 'event'
  ).map(c => c.id);
  if (rareIds.length) items.push({
    id: 'end_card_rare', type: 'card_choice', cardIds: rareIds, allUpgraded: true,
    modalTitle: '🌟 自選 1 張升級金卡（DES / 3DES）',
    label: '自選 1 張升級金卡（DES / 3DES 全池）', icon: '🌟'
  });
  if (uncommonIds.length) items.push({
    id: 'end_card_uncommon', type: 'card_choice', cardIds: uncommonIds, allUpgraded: true,
    modalTitle: '🔷 自選 1 張升級藍卡（DES / 3DES）',
    label: '自選 1 張升級藍卡（DES / 3DES 全池）', icon: '🔷'
  });
  if (commonIds.length) items.push({
    id: 'end_card_common', type: 'card_choice', cardIds: commonIds, allUpgraded: true,
    modalTitle: '⚪ 自選 1 張升級白卡（DES / 3DES）',
    label: '自選 1 張升級白卡（DES / 3DES 全池）', icon: '⚪'
  });
  if (neutralIds.length) items.push({
    id: 'end_card_neutral', type: 'card_choice', cardIds: neutralIds, allUpgraded: true,
    modalTitle: '💎 自選 1 張升級無色卡（無色全池）',
    label: '自選 1 張升級無色卡（無色全池）', icon: '💎'
  });

  openLootScreen({ title: '終焉戰利品 · 迎向最終之幕', items, battle: false, postLeeEnding: true }, true);
}

function generateChestLoot() {
  const bonus = G.relics.includes('rel_mirror') ? 35 : 0;
  const goldAmt = applyAscGoldGain(35 + Math.floor(Math.random() * 25) + bonus);
  const items = [{ id: 'gold', type: 'gold', amount: goldAmt, label: `${goldAmt} 金幣`, icon: '🪙' }];
  const got = rollRelicByRarity({ common: 50, uncommon: 35, rare: 15 });
  if (got) {
    markRelicsSeen([got.id]);
    items.push({ id: 'relic_' + got.id, type: 'relic', relicId: got.id, label: got.name, desc: got.desc, icon: got.icon });
  }
  return { title: '好好搜刮！', items };
}

function openChestRoom(chestData, doSave = true) {
  G._pendingChest = chestData;
  document.getElementById('chest-hero').innerHTML = getHeroSpriteSVG(G.hero.id);
  document.getElementById('chest-stage-btn').innerHTML = getChestSVG();
  if (doSave) saveFloorSnapshot('chest', chestData);
  showScreen('scr-chest');
}

function openChestLoot() {
  const data = G._pendingChest || generateChestLoot();
  openLootScreen(data, true);
}

function openLootScreen(lootState, doSave = true) {
  G.lootState = lootState;
  document.getElementById('loot-hero-bg').innerHTML = getHeroSpriteSVG(G.hero.id);
  document.getElementById('loot-ribbon-title').textContent = lootState.title || '好好搜刮！';
  renderLootList();
  if (doSave) saveFloorSnapshot('loot', lootState);
  showScreen('scr-loot');
}

function renderLootList() {
  const list = document.getElementById('loot-list');
  const items = G.lootState.items;
  list.innerHTML = '';

  if (items.length === 0) {
    list.innerHTML = `<div style="color:#94a3b8;text-align:center;margin:auto;font-weight:700;">已搜刮完所有戰利品！</div>`;
  } else {
    items.forEach((it, idx) => {
      const btn = document.createElement('button');
      btn.className = 'loot-item-btn';
      if (it.type === 'relic') {
        const relic = GAME_DATA.relics[it.relicId];
        const desc = it.desc || (relic ? relic.desc : '');
        btn.title = `${it.label}：${desc}`;
        btn.innerHTML = `<span class="loot-item-ico">${relic ? renderRelicIcon(relic) : it.icon}</span>
          <span class="loot-item-text">
            <span style="color:#fde047;">${it.label}</span>
            <span class="loot-item-desc">${desc}</span>
          </span>`;
      } else if (it.type === 'potion') {
        const pot = GAME_DATA.potions[it.potionId];
        const desc = it.desc || (pot ? pot.desc : '');
        const maxSlots = getMaxPotionSlots();
        const full = Array.isArray(G.potions) && G.potions.slice(0, maxSlots).every(Boolean);
        btn.title = `${it.label}：${desc}`;
        btn.innerHTML = `<span class="loot-item-ico" style="width:30px;height:30px;">${pot ? getPotionSVG(pot) : '🧪'}</span>
          <span class="loot-item-text">
            <span style="color:#7dd3fc;">${it.label}${pot ? `<span class="pot-rar-tag pt-${pot.rarity}">${POTION_RAR_ZH[pot.rarity]}</span>` : ''}</span>
            <span class="loot-item-desc">${desc}${full ? ` <strong style="color:#fca5a5;">（藥水欄已滿 ${maxSlots}/${maxSlots}，請先丟棄或飲用）</strong>` : ''}</span>
          </span>`;
      } else {
        btn.innerHTML = `<span class="loot-item-ico">${it.icon}</span><span>${it.label}</span>`;
      }
      btn.onclick = () => claimLootItem(idx);
      list.appendChild(btn);
    });
  }

  const arrow = document.getElementById('loot-proceed-btn');
  if (items.length === 0) {
    arrow.textContent = '前進 ➔';
    arrow.classList.add('proceed');
  } else {
    arrow.textContent = '略過獎勵';
    arrow.classList.remove('proceed');
  }
}

function claimLootItem(idx) {
  const it = G.lootState.items[idx];
  if (!it) return;
  // SL 保護：領取戰利品／選擇卡牌獎勵時絕不覆寫剛進入獎勵畫面時的快照，
  // 若玩家選完後反悔 SL，將完整回到剛戰鬥完的狀態並維持同一組固定獎勵與卡牌選項（直到點擊前進才正式存檔）。
  if (it.type === 'gold') {
    G.gold += it.amount;
    G.lootState.items.splice(idx, 1);
    updateTopBar();
    renderLootList();
  } else if (it.type === 'relic') {
    grantRelic(it.relicId);
    G.lootState.items.splice(idx, 1);
    updateTopBar();
    renderLootList();
  } else if (it.type === 'potion') {
    if (!addPotionToBelt(it.potionId)) {
      renderLootList();
      return;
    }
    G.lootState.items.splice(idx, 1);
    updateTopBar();
    renderLootList();
  } else if (it.type === 'card_choice') {
    markCardsSeen(it.cardIds);
    const cards = it.cardIds.map(id => it.allUpgraded ? prepareAcquiredCard(cloneCard(id, true)) : makeOfferedCard(id, it.upgradedIds));
    openCustomCardModal(it.modalTitle || '🃏 選擇 1 張卡牌加入牌組', cards, picked => {
      addCardToDeck(picked);
      G.lootState.items.splice(idx, 1);
      closeCardModal();
      updateTopBar();
      renderLootList();
      spawnCardToDeckFly(picked);
    }, false, !it.allUpgraded);
  }
}

// ==================== 10. 休息 / 商店 / 事件 / 彈窗 / 結局 ====================
function restHeal() {
  const extra = G.relics.includes('rel_padding') ? 10 : 0;
  G.hp = Math.min(G.maxHp, G.hp + Math.round(G.maxHp * 0.30) + extra);
  finishNode();
}

function makeUpgradedPreview(card) {
  const copy = Object.assign({}, card);
  upgradeCardObj(copy);
  return copy;
}

function describeUpgradeDiff(before, after) {
  const diffs = [];
  if (after.cost < before.cost) diffs.push(`費用 ${before.cost} → ${after.cost}`);
  if (after.damage > before.damage) diffs.push(`傷害 ${before.damage} → ${after.damage}`);
  if (after.block > before.block) diffs.push(`格擋 ${before.block} → ${after.block}`);
  if (after.draw > before.draw) diffs.push(`抽牌 ${before.draw} → ${after.draw}`);
  if (after.energyGain > before.energyGain) diffs.push(`能量 ${before.energyGain} → ${after.energyGain}`);
  if (after.vuln > before.vuln) diffs.push(`易傷 ${before.vuln} → ${after.vuln} 層`);
  if (after.weak > before.weak) diffs.push(`虛弱 ${before.weak} → ${after.weak} 層`);
  if (before.id === 'des_u_flaring' && after.upgraded) diffs.push('下張攻擊增傷 +6 → +9');
  return diffs.length > 0 ? diffs.join(' ｜ ') : '能力強化';
}

function pulseDeckTopBtn() {
  const btn = document.getElementById('tb-deck-btn');
  if (!btn) return;
  btn.classList.remove('deck-pulse');
  void btn.offsetWidth;
  btn.classList.add('deck-pulse');
}

function spawnCardToDeckFly(cardsOrCard, origin = null) {
  const list = (Array.isArray(cardsOrCard) ? cardsOrCard : [cardsOrCard]).filter(Boolean);
  if (list.length === 0) return;
  const deckBtn = document.getElementById('tb-deck-btn') || document.getElementById('tb-deck-cnt');
  const dr = deckBtn ? deckBtn.getBoundingClientRect() : { left: window.innerWidth - 76, top: 18, width: 32, height: 32 };
  const endX = dr.left + dr.width / 2;
  const endY = dr.top + dr.height / 2;

  let baseX = window.innerWidth * 0.5;
  let baseY = window.innerHeight * 0.52;
  if (origin && typeof origin.getBoundingClientRect === 'function') {
    const r = origin.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) { baseX = r.left + r.width / 2; baseY = r.top + r.height / 2; }
  } else if (origin && typeof origin.x === 'number' && typeof origin.y === 'number') {
    baseX = origin.x; baseY = origin.y;
  }

  const total = list.length;
  const flyMs = fastModeEnabled ? 270 : 440;
  const holdMs = fastModeEnabled ? 55 : 115;
  list.forEach((card, idx) => {
    const delay = idx * (fastModeEnabled ? 65 : 115);
    setTimeout(() => {
      const wrap = document.createElement('div');
      wrap.className = 'card-fly-to-deck';
      const el = buildCardElement(card, null, true, -1, false, null, true);
      wrap.appendChild(el);
      document.body.appendChild(wrap);
      const w = el.offsetWidth || 136;
      const h = el.offsetHeight || 190;
      const spreadX = total > 1 ? (idx - (total - 1) / 2) * Math.min(110, (window.innerWidth * 0.55) / total) : 0;
      const sx = baseX + spreadX - w / 2;
      const sy = baseY - h / 2;
      const ex = endX - w / 2;
      const ey = endY - h / 2;

      wrap.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) scale(0.72)`;
      wrap.style.opacity = '0.96';
      requestAnimationFrame(() => {
        wrap.style.transition = `transform ${holdMs}ms cubic-bezier(0.2, 0.9, 0.3, 1.15)`;
        wrap.style.transform = `translate3d(${sx.toFixed(1)}px, ${(sy - 14).toFixed(1)}px, 0) scale(0.86)`;
        setTimeout(() => {
          wrap.style.transition = `transform ${flyMs}ms cubic-bezier(0.45, 0.05, 0.25, 1), opacity ${flyMs}ms ease-in`;
          wrap.style.transform = `translate3d(${ex.toFixed(1)}px, ${ey.toFixed(1)}px, 0) scale(0.16) rotate(14deg)`;
          wrap.style.opacity = '0.25';
          setTimeout(() => {
            wrap.remove();
            pulseDeckTopBtn();
          }, flyMs + 20);
        }, holdMs);
      });
    }, delay);
  });
}

function playCardUpgradeAnim(pairs, title = '⚒️ 鍛造強化完成！') {
  const valid = (pairs || []).filter(p => p && p.before && p.after);
  if (valid.length === 0) return Promise.resolve();
  return new Promise(resolve => {
    const prev = document.querySelector('.card-upgrade-fx-overlay');
    if (prev) prev.remove();
    const ov = document.createElement('div');
    ov.className = 'card-upgrade-fx-overlay';
    ov.innerHTML = `<div class="upg-fx-title">${title}</div><div class="upg-fx-row"></div><div class="upg-fx-hint">點擊任意處繼續</div>`;
    const row = ov.querySelector('.upg-fx-row');
    const slots = valid.map(p => {
      const slot = document.createElement('div');
      slot.className = 'upg-fx-slot';
      slot.appendChild(buildCardElement(p.before, null, true, -1, false, null, true));
      row.appendChild(slot);
      return { slot, after: p.after };
    });
    document.body.appendChild(ov);

    let done = false;
    let t1 = 0, t2 = 0;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(t1);
      clearTimeout(t2);
      const origins = slots.map(s => {
        const r = s.slot.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      ov.remove();
      slots.forEach((s, idx) => spawnCardToDeckFly([s.after], origins[idx]));
      resolve();
    };
    ov.onclick = finish;

    const preMs = fastModeEnabled ? 180 : 340;
    const postMs = fastModeEnabled ? 420 : 820;
    t1 = setTimeout(() => {
      if (done) return;
      slots.forEach(s => {
        s.slot.classList.add('striking');
        const burst = document.createElement('div');
        burst.className = 'upg-fx-burst';
        s.slot.appendChild(burst);
        setTimeout(() => {
          if (done) return;
          s.slot.innerHTML = '';
          s.slot.appendChild(buildCardElement(s.after, null, true, -1, false, null, true));
          const b2 = document.createElement('div');
          b2.className = 'upg-fx-burst';
          s.slot.appendChild(b2);
        }, 150);
      });
      t2 = setTimeout(finish, postMs);
    }, preMs);
  });
}

function openUpgradeModal() {
  const list = G.deck.filter(c => !c.upgraded && c.type !== 'status' && c.type !== 'curse');
  if (list.length === 0) { finishNode(); return; }
  openCustomCardModal('⚒️ 選擇 1 張牌預覽鍛造效果', list, c => openForgeConfirm(c), false, false);
}

function openForgeConfirm(card) {
  const after = makeUpgradedPreview(card);
  const diffTxt = describeUpgradeDiff(card, after);
  const linkedMeta = CARD_LINKED_PREVIEW[card.special] || null;

  document.getElementById('modal-title').textContent = '⚒️ 確認是否鍛造此卡牌？';
  document.getElementById('modal-cards').style.display = 'none';
  document.getElementById('modal-footer').classList.remove('show');

  const stage = document.getElementById('modal-forge-preview');
  stage.style.display = 'block';
  stage.innerHTML = `
    <div class="upgrade-compare-stage">
      <div class="upgrade-diff-badge">✨ 強化效果：${diffTxt}</div>
      <div class="upgrade-compare-cards">
        <div>
          <div class="upgrade-slot-label">升級前</div>
          <div id="forge-slot-before"></div>
        </div>
        <div class="upgrade-arrow">➔</div>
        <div>
          <div class="upgrade-slot-label after">升級後 (+)</div>
          <div id="forge-slot-after"></div>
        </div>
        ${linkedMeta ? `<div><div class="upgrade-slot-label" style="color:#fca5a5;">${linkedMeta.label}</div><div id="forge-slot-linked"></div></div>` : ''}
      </div>
      <div style="display:flex;gap:14px;flex-wrap:wrap;justify-content:center;margin-top:6px;">
        <button class="action-btn primary" id="btn-confirm-forge">⚒️ 確認鍛造</button>
        <button class="action-btn" onclick="openUpgradeModal()">↩️ 重新選擇</button>
        <button class="action-btn" onclick="closeCardModal()">取消返回營火</button>
      </div>
    </div>
  `;
  document.getElementById('forge-slot-before').appendChild(buildCardElement(card, null, true, -1, false, null, true));
  document.getElementById('forge-slot-after').appendChild(buildCardElement(after, null, true, -1, false, null, true));
  if (linkedMeta) {
    document.getElementById('forge-slot-linked').appendChild(buildCardElement(cloneCard(linkedMeta.cardId), null, true, -1, false, null, true));
  }
  document.getElementById('btn-confirm-forge').onclick = async () => {
    const beforeSnap = Object.assign({}, card);
    upgradeCardObj(card);
    closeCardModal();
    updateTopBar();
    await playCardUpgradeAnim([{ before: beforeSnap, after: card }], '⚒️ 營火鍛造完成！');
    finishNode();
  };
}

function applyShopDiscount(price) {
  return G.relics.includes('rel_vip') ? Math.round(price * 0.75) : price;
}

function getShopRemovePrice() {
  const cnt = (G && G.shopRemoveCount) ? G.shopRemoveCount : 0;
  return applyShopDiscount(50 + cnt * 25);
}

function generateShopData() {
  // 商店遺物：必出 1 件商店專屬遺物(若有) + 2 件普通/罕見/稀有遺物
  const relicIds = [];
  const shopRelic = rollRelicExact('shop');
  if (shopRelic) relicIds.push(shopRelic.id);
  const genPool = shuffle(Object.values(GAME_DATA.relics).filter(r =>
    (r.rarity === 'common' || r.rarity === 'uncommon' || r.rarity === 'rare') && !G.relics.includes(r.id)
  ));
  while (relicIds.length < 3 && genPool.length > 0) {
    relicIds.push(genPool.pop().id);
  }

  // 商店藥水：3 瓶不重複藥水（普通 60% / 罕見 28% / 稀有 12%）
  const potionIds = [];
  for (let i = 0; i < 3; i++) {
    const pot = rollPotionByRarity({ common: 60, uncommon: 28, rare: 12 }, potionIds);
    if (pot) potionIds.push(pot.id);
  }

  // 上排固定 5 張角色卡：攻擊×2、技能×2、能力×1；左下固定 2 張無色卡（進階 Lv.3 貧乏下調金卡率）
  const atkW = getAscAdjustedCardWeights({ common: 45, uncommon: 40, rare: 15 });
  const pwrW = getAscAdjustedCardWeights({ common: 0, uncommon: 60, rare: 40 });
  const colW = getAscAdjustedCardWeights({ common: 30, uncommon: 45, rare: 25 });
  const atkIds = rollWeightedCardsByType(G.hero.id, 'attack', 2, atkW);
  const sklIds = rollWeightedCardsByType(G.hero.id, 'skill', 2, atkW);
  const pwrIds = rollWeightedCardsByType(G.hero.id, 'power', 1, pwrW);
  const classIds = [...atkIds, ...sklIds, ...pwrIds];
  const colorlessIds = rollColorlessCards(2, colW);
  const cardIds = [...classIds, ...colorlessIds];
  // 商人規則：每間商店必有 1 張職業卡牌以 5 折特價出售（索引鎖定於 shopData，SL 不變）
  const saleCardIdx = classIds.length > 0 ? Math.floor(Math.random() * classIds.length) : 0;
  return { relicIds, potionIds, classIds, colorlessIds, cardIds, upgradedIds: rollOfferedUpgrades(cardIds), saleCardIdx, removed: false, boughtCards: [], boughtPotions: [] };
}

function fitShopCarpet() {
  const scr = document.getElementById('scr-shop');
  const stage = scr && scr.querySelector('.shop-stage');
  const shell = document.getElementById('shop-fit-shell');
  const carpet = shell && shell.querySelector('.shop-carpet');
  if (!scr || !scr.classList.contains('active') || !stage || !shell || !carpet) return;

  carpet.style.transform = 'none';
  shell.style.width = '';
  shell.style.height = '';
  shell.style.marginLeft = '0px';
  stage.style.paddingTop = '';

  const leaveBtn = scr.querySelector('.shop-leave-ribbon');
  const upToggle = scr.querySelector('.shop-up-floating');
  const rBar = document.getElementById('sts-relic-bar');
  const natW = carpet.offsetWidth || 920;
  const natH = carpet.offsetHeight || 490;
  const isShort = window.innerHeight <= 560;

  // 先嘗試以最大可用空間計算，再檢查左上角遺物欄是否真的與地毯重疊
  const calcScale = (padTopExtra) => {
    stage.style.paddingTop = padTopExtra > 0 ? (padTopExtra + 'px') : '';
    const stageRect = stage.getBoundingClientRect();
    const cs = getComputedStyle(stage);
    const padTop = parseFloat(cs.paddingTop) || 0;
    const padBot = parseFloat(cs.paddingBottom) || 0;
    const padL = parseFloat(cs.paddingLeft) || 0;
    const padR = parseFloat(cs.paddingRight) || 0;
    const availW = Math.max(240, stageRect.width - padL - padR - (isShort ? 4 : 10));
    const availH = Math.max(160, stageRect.height - padTop - padBot - (isShort ? 2 : 6));
    const sc = Math.min(1.06, availW / natW, availH / natH);
    return { sc, stageRect, padTop };
  };

  let { sc: scale, stageRect } = calcScale(0);
  if (rBar && rBar.classList.contains('show') && rBar.children.length > 0) {
    const lastRelic = rBar.lastElementChild;
    const rbRect = rBar.getBoundingClientRect();
    const relicRight = lastRelic ? Math.max(rbRect.left, lastRelic.getBoundingClientRect().right) : rbRect.right;
    const estLeft = (stageRect.width - natW * scale) / 2;
    const estTop = stageRect.top + Math.max(0, (stageRect.height - natH * scale) / 2);
    if (relicRight + 6 > estLeft && rbRect.bottom + 4 > estTop) {
      const neededTop = Math.max(6, Math.ceil(rbRect.bottom - stageRect.top) + 4);
      ({ sc: scale, stageRect } = calcScale(neededTop));
    }
  }

  const scaledW = Math.round(natW * scale);
  const scaledH = Math.round(natH * scale);
  shell.style.width = scaledW + 'px';
  shell.style.height = scaledH + 'px';
  carpet.style.transform = `scale(${scale.toFixed(4)})`;

  // 若極窄視窗使左下「離開」或右下鍛造開關與地毯重疊，自動微調水平置中偏移
  if (leaveBtn) {
    const lr = leaveBtn.getBoundingClientRect();
    const ur = upToggle ? upToggle.getBoundingClientRect() : null;
    const freeLeft = (stageRect.width - scaledW) / 2;
    const overlapL = (lr.right + 6) - freeLeft;
    if (overlapL > 0) {
      const maxShiftR = ur ? Math.max(0, (ur.left - 6) - (freeLeft + scaledW)) : Math.max(0, stageRect.width - scaledW - 6);
      shell.style.marginLeft = Math.min(overlapL, maxShiftR) + 'px';
    }
  }
}

function openShopFromData(shopData, doSave = false, resetToggle = true) {
  if (!shopData.nodeId && G && G.currentNodeId) shopData.nodeId = G.currentNodeId;
  G._shopData = shopData;
  document.querySelector('.shop-leave-ribbon').textContent = shopData.isWangShop ? '離開並前往地圖' : '離開';
  if (!shopData.boughtCards) shopData.boughtCards = [];
  if (!shopData.potionIds) shopData.potionIds = [];
  if (!shopData.boughtPotions) shopData.boughtPotions = [];
  if (!shopData.classIds || !shopData.colorlessIds) {
    // 兼容舊存檔
    const all = shopData.cardIds || [];
    shopData.classIds = all.filter(id => GAME_DATA.cards[id] && GAME_DATA.cards[id].hero !== 'NEUTRAL');
    shopData.colorlessIds = all.filter(id => GAME_DATA.cards[id] && GAME_DATA.cards[id].hero === 'NEUTRAL');
    shopData.cardIds = [...shopData.classIds, ...shopData.colorlessIds];
  }
  if (typeof shopData.saleCardIdx !== 'number' || shopData.saleCardIdx < 0 || shopData.saleCardIdx >= (shopData.classIds.length || 1)) {
    shopData.saleCardIdx = 0;
  }
  markCardsSeen(shopData.cardIds);
  markRelicsSeen(shopData.relicIds);
  markPotionsSeen(shopData.potionIds);
  if (resetToggle) {
    const chk = document.getElementById('chk-shop-upgrade');
    if (chk) chk.checked = false;
  }
  renderShop();
  if (doSave) saveFloorSnapshot('shop', shopData);
  showScreen('scr-shop');
  requestAnimationFrame(fitShopCarpet);
}

let suppressShopClickUntil = 0;

function bindShopLongPress(el, onLongPress) {
  if (!el || typeof onLongPress !== 'function') return;
  let timer = null;
  let sx = 0, sy = 0;
  const clear = () => {
    if (timer) { clearTimeout(timer); timer = null; }
  };
  el.addEventListener('pointerdown', ev => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    clear();
    sx = ev.clientX; sy = ev.clientY;
    timer = setTimeout(() => {
      timer = null;
      suppressShopClickUntil = Date.now() + 450;
      hideInfoPopup();
      onLongPress();
    }, 360);
  });
  el.addEventListener('pointermove', ev => {
    if (!timer) return;
    if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 12) clear();
  });
  el.addEventListener('pointerup', clear);
  el.addEventListener('pointercancel', clear);
  el.addEventListener('pointerleave', clear);
  el.addEventListener('contextmenu', ev => { ev.preventDefault(); });
  el.addEventListener('click', ev => {
    if (Date.now() < suppressShopClickUntil) {
      ev.preventDefault();
      ev.stopPropagation();
    }
  }, true);
}

function renderShopCardSlot(cid, globalIdx, shopData, showUp) {
  const c = GAME_DATA.cards[cid];
  const bought = shopData.boughtCards.includes(globalIdx);
  const isSale = (typeof shopData.saleCardIdx === 'number' && globalIdx === shopData.saleCardIdx);
  const normalPrice = applyShopDiscount(getCardShopPrice(c));
  const price = isSale ? Math.max(10, Math.round(normalPrice * 0.5)) : normalPrice;
  const slot = document.createElement('div');
  slot.className = 'shop-card-slot' + (bought ? ' sold' : '') + (isSale && !bought ? ' on-sale' : '');

  if (bought) {
    slot.innerHTML = `<div class="shop-sold-placeholder">已售出</div><button class="shop-price-btn" disabled>已購買 ✓</button>`;
    return slot;
  }

  if (isSale) {
    const tag = document.createElement('div');
    tag.className = 'shop-sale-tag';
    tag.textContent = '特價 50%';
    slot.appendChild(tag);
  }

  const obj = makeOfferedCard(cid, shopData.upgradedIds);
  const dispCard = showUp ? makeUpgradedPreview(obj) : obj;
  let cardEl = null;

  const buyThisCard = (fromModal = false) => {
    if (!G || !G._shopData) return false;
    if (G._shopData.boughtCards.includes(globalIdx) || G.gold < price) return false;
    hideEventCardHoverPreview();
    const sr = cardEl ? cardEl.getBoundingClientRect() : null;
    const boughtCard = makeOfferedCard(cid, G._shopData.upgradedIds);
    G.gold -= price; addCardToDeck(boughtCard);
    G._shopData.boughtCards.push(globalIdx);
    if (fromModal) closeCardModal();
    updateTopBar();
    renderShop();
    const ox = (sr && sr.width > 0) ? (sr.left + sr.width / 2) : (window.innerWidth * 0.5);
    const oy = (sr && sr.height > 0) ? (sr.top + sr.height / 2) : (window.innerHeight * 0.5);
    spawnCardToDeckFly(boughtCard, { x: ox, y: oy });
    return true;
  };

  const inspectThisCard = () => openShopItemInspect({
    type: 'card', cid, globalIdx, isSale, normalPrice, price,
    onBuy: () => buyThisCard(true)
  });

  cardEl = buildCardElement(dispCard, inspectThisCard, true);
  slot.appendChild(cardEl);

  const btn = document.createElement('button');
  btn.className = 'shop-price-btn' + (isSale ? ' is-sale' : '') + (G.gold < price ? ' cant-afford' : '');
  btn.innerHTML = isSale
    ? `🪙 <span class="shop-orig-price">${normalPrice}</span> <span class="shop-sale-price">${price}</span>`
    : `🪙 ${price}`;
  btn.onclick = () => {
    if (G.gold < price) { inspectThisCard(); return; }
    buyThisCard(false);
  };
  slot.appendChild(btn);
  bindShopLongPress(slot, inspectThisCard);
  return slot;
}

function renderShop() {
  if (!G || !G._shopData) return;
  const shopData = G._shopData;
  const showUp = !!document.getElementById('chk-shop-upgrade')?.checked;

  // 1. 上排：5 張職業卡（2 攻 + 2 技 + 1 能）
  const topRow = document.getElementById('shop-class-cards');
  topRow.innerHTML = '';
  const classIds = shopData.classIds || [];
  classIds.forEach((cid, i) => {
    topRow.appendChild(renderShopCardSlot(cid, i, shopData, showUp));
  });

  // 2. 左下：2 張無色卡
  const colWrap = document.getElementById('shop-colorless');
  colWrap.innerHTML = '';
  const colorlessIds = shopData.colorlessIds || [];
  colorlessIds.forEach((cid, i) => {
    colWrap.appendChild(renderShopCardSlot(cid, classIds.length + i, shopData, showUp));
  });

  // 3. 下中第一排：3 件遺物（圖示＋價簽，懸停提示＆長按開啟含現有金幣與購買鈕的商品資訊）
  const rShelf = document.getElementById('shop-relics');
  rShelf.innerHTML = '';
  (shopData.relicIds || []).forEach(rid => {
    const r = GAME_DATA.relics[rid];
    if (!r) return;
    const owned = G.relics.includes(rid);
    const price = applyShopDiscount(r.price);
    const cantAfford = !owned && (G.gold < price);
    const item = document.createElement('div');
    item.className = 'shop-goods-item';

    const buyRelic = (fromModal = false) => {
      if (G.gold < price || G.relics.includes(rid)) return false;
      hideInfoPopup();
      G.gold -= price; grantRelic(rid);
      if (fromModal) closeCardModal();
      updateTopBar();
      renderShop(); // 買到 VIP 75 折立刻套用全場價格！
      return true;
    };

    const inspectRelic = () => openShopItemInspect({
      type: 'relic', rid, price,
      onBuy: () => buyRelic(true)
    });

    const icoBtn = document.createElement('button');
    icoBtn.className = 'shop-goods-btn' + (cantAfford ? ' cant-buy' : '');
    icoBtn.disabled = owned;
    icoBtn.textContent = r.icon;
    icoBtn.onclick = () => {
      if (owned) return;
      if (G.gold < price) { inspectRelic(); return; }
      buyRelic(false);
    };
    icoBtn.onmouseenter = () => {
      const pop = document.getElementById('sts-info-popup');
      pop.innerHTML = `
        <div class="sts-tip-card">
          <div class="sts-tip-title"><span>${r.name}</span><span class="relic-rar-tag rt-${r.rarity}">${RELIC_RAR_ZH[r.rarity]}</span></div>
          <div class="sts-tip-body">${r.desc}</div>
        </div>`;
      positionInfoPopup(icoBtn.getBoundingClientRect());
    };
    icoBtn.onmouseleave = hideInfoPopup;

    const pBtn = document.createElement('button');
    pBtn.className = 'shop-price-btn' + (cantAfford ? ' cant-afford' : '');
    pBtn.disabled = owned;
    pBtn.textContent = owned ? '已購 ✓' : `🪙 ${price}`;
    pBtn.onclick = () => {
      if (owned) return;
      if (G.gold < price) { inspectRelic(); return; }
      buyRelic(false);
    };

    item.appendChild(icoBtn);
    item.appendChild(pBtn);
    if (!owned) bindShopLongPress(item, inspectRelic);
    rShelf.appendChild(item);
  });

  // 4. 下中第二排：3 瓶藥水（圖示＋價簽，懸停提示＆長按開啟含現有金幣與購買鈕的商品資訊）
  const pShelf = document.getElementById('shop-potions');
  pShelf.innerHTML = '';
  const maxSlots = getMaxPotionSlots();
  const beltFull = Array.isArray(G.potions) && G.potions.slice(0, maxSlots).every(Boolean);
  (shopData.potionIds || []).forEach((pid, pIdx) => {
    const p = GAME_DATA.potions[pid];
    if (!p) return;
    const bought = (shopData.boughtPotions || []).includes(pIdx);
    const price = applyShopDiscount(p.price);
    const cantBuy = !bought && (beltFull || G.gold < price);
    const item = document.createElement('div');
    item.className = 'shop-goods-item';

    const buyPotion = (fromModal = false) => {
      const curMax = getMaxPotionSlots();
      const curFull = Array.isArray(G.potions) && G.potions.slice(0, curMax).every(Boolean);
      if ((shopData.boughtPotions || []).includes(pIdx) || curFull || G.gold < price) return false;
      if (!addPotionToBelt(pid)) return false;
      hideInfoPopup();
      G.gold -= price;
      shopData.boughtPotions.push(pIdx);
      if (fromModal) closeCardModal();
      updateTopBar();
      renderShop();
      return true;
    };

    const inspectPotion = () => openShopItemInspect({
      type: 'potion', pid, pIdx, price,
      onBuy: () => buyPotion(true)
    });

    const icoBtn = document.createElement('button');
    icoBtn.className = 'shop-goods-btn' + (cantBuy ? ' cant-buy' : '');
    icoBtn.disabled = bought;
    icoBtn.innerHTML = getPotionSVG(p);
    icoBtn.onclick = inspectPotion;
    icoBtn.onmouseenter = () => {
      const pop = document.getElementById('sts-info-popup');
      pop.innerHTML = `
        <div class="sts-tip-card">
          <div class="sts-tip-title"><span>${p.name}</span><span class="pot-rar-tag pt-${p.rarity}">${POTION_RAR_ZH[p.rarity]}</span></div>
          <div class="sts-tip-body">${p.desc}${beltFull && !bought ? `<br><span class="hl-r">（藥水欄已滿 ${maxSlots}/${maxSlots}）</span>` : ''}</div>
        </div>`;
      positionInfoPopup(icoBtn.getBoundingClientRect());
    };
    icoBtn.onmouseleave = hideInfoPopup;

    const pBtn = document.createElement('button');
    pBtn.className = 'shop-price-btn' + (!bought && G.gold < price ? ' cant-afford' : '');
    pBtn.disabled = bought;
    pBtn.textContent = bought ? '已購 ✓' : (beltFull ? '欄位滿' : `🪙 ${price}`);
    pBtn.onclick = inspectPotion;

    item.appendChild(icoBtn);
    item.appendChild(pBtn);
    if (!bought) bindShopLongPress(item, inspectPotion);
    pShelf.appendChild(item);
  });

  // 5. 右下：卡牌移除服務（初始 50 金幣，每移除一次 +25 金幣）
  const remSlot = document.getElementById('shop-remove-slot');
  const remPrice = getShopRemovePrice();
  const remRemoved = !!shopData.removed;
  const remCantAfford = !remRemoved && (G.gold < remPrice);
  const inspectRemove = () => openShopItemInspect({
    type: 'remove', price: remPrice,
    onBuy: () => {
      if (G.gold < remPrice || (G._shopData && G._shopData.removed)) return false;
      closeCardModal();
      shopRemoveCard();
      return true;
    }
  });
  remSlot.innerHTML = `
    <button class="shop-remove-placard ${remCantAfford ? 'cant-buy' : ''}" id="shop-remove-btn" ${remRemoved ? 'disabled' : ''}>
      <div class="srp-title">卡牌移除服務</div>
      <svg viewBox="0 0 88 94" width="84" height="90" aria-hidden="true">
        <g transform="rotate(-10 44 46)">
          <rect x="20" y="10" width="44" height="58" rx="5" fill="#1e293b" stroke="#cbd5e1" stroke-width="2.5"/>
          <path d="M18 36 L34 31 L42 42 L54 34 L66 40" fill="none" stroke="#475569" stroke-width="3.5"/>
          <path d="M22 38 L35 33 L42 43 L54 36 L64 41" fill="none" stroke="#ef4444" stroke-width="2" stroke-dasharray="3 2"/>
        </g>
        <path d="M22 66 Q32 82 50 76" fill="none" stroke="#fbbf24" stroke-width="4" stroke-linecap="round"/>
        <polygon points="55,74 44,69 47,82" fill="#fbbf24"/>
        <rect x="52" y="58" width="24" height="30" rx="3" fill="#fef3c7" stroke="#b45309" stroke-width="2"/>
        <line x1="64" y1="64" x2="64" y2="75" stroke="#dc2626" stroke-width="3.2" stroke-linecap="round"/>
        <circle cx="64" cy="81" r="2.2" fill="#dc2626"/>
      </svg>
      <div class="srp-sub">${remRemoved ? '本層已使用 ✓' : '從牌組永久移除 1 張'}</div>
    </button>
    <button class="shop-price-btn ${remCantAfford ? 'cant-afford' : ''}" ${remRemoved ? 'disabled' : ''}>
      ${remRemoved ? '已使用 ✓' : `🪙 ${remPrice}`}
    </button>
  `;
  const remBtns = remSlot.querySelectorAll('button');
  remBtns.forEach(b => {
    b.onclick = () => {
      if (remRemoved) return;
      if (G.gold < remPrice) { inspectRemove(); return; }
      shopRemoveCard();
    };
  });
  if (!remRemoved && !remSlot._lpBound) {
    remSlot._lpBound = true;
    bindShopLongPress(remSlot, () => {
      if (!G || !G._shopData || G._shopData.removed) return;
      const curPrice = getShopRemovePrice();
      openShopItemInspect({
        type: 'remove', price: curPrice,
        onBuy: () => {
          if (G.gold < curPrice || (G._shopData && G._shopData.removed)) return false;
          closeCardModal();
          shopRemoveCard();
          return true;
        }
      });
    });
  }
  requestAnimationFrame(fitShopCarpet);
}

function openShopItemInspect(info) {
  if (!G || !info) return;
  hideInfoPopup();
  hideEventCardHoverPreview();
  pileModalContext = null;
  modalMandatory = false;
  const shopData = G._shopData || {};
  const curGold = G.gold || 0;
  const price = typeof info.price === 'number' ? info.price : 0;
  const canAfford = curGold >= price;
  const shortAmt = Math.max(0, price - curGold);

  document.getElementById('modal-close-btn').style.display = 'inline-block';
  document.getElementById('modal-cards').style.display = 'none';
  document.getElementById('modal-footer').classList.remove('show');
  const stage = document.getElementById('modal-forge-preview');
  stage.style.display = 'block';

  const priceDisplay = (info.isSale && typeof info.normalPrice === 'number')
    ? `🪙 <span class="shop-orig-price">${info.normalPrice}</span> <span class="shop-sale-price">${price}</span>（半價特賣）`
    : `🪙 ${price}`;
  const walletHtml = `
    <div class="shop-inspect-wallet">
      <span>💰 現有金幣：<strong class="siw-gold">${curGold}</strong></span>
      <span>🏷️ 商品價格：<strong class="siw-price">${priceDisplay}</strong>${!canAfford ? ` <span class="siw-short">（還差 ${shortAmt} 金幣）</span>` : ''}</span>
    </div>`;

  let sold = false;
  let extraBlocked = false;
  let buyLabel = `🛒 購買（🪙 ${price}）`;

  if (info.type === 'card') {
    const card = makeOfferedCard(info.cid, shopData.upgradedIds);
    const after = makeUpgradedPreview(card);
    const diffTxt = describeUpgradeDiff(card, after);
    const linkedMeta = CARD_LINKED_PREVIEW[card.special] || null;
    sold = typeof info.globalIdx === 'number' && Array.isArray(shopData.boughtCards) && shopData.boughtCards.includes(info.globalIdx);
    buyLabel = sold ? '已購買 ✓' : (canAfford ? `🛒 購買卡牌（🪙 ${price}）` : `🪙 金幣不足（${price}）`);
    document.getElementById('modal-title').textContent = `🛍️ 商店卡牌資訊：${card.name}`;
    stage.innerHTML = `
      <div class="upgrade-compare-stage">
        ${walletHtml}
        <div class="upgrade-diff-badge">${card.upgraded ? '已升級' : '✨ 鍛造強化：' + diffTxt}</div>
        <div class="upgrade-compare-cards">
          <div>
            <div class="upgrade-slot-label">${card.upgraded ? '商品卡牌' : '鍛造前'}</div>
            <div id="insp-slot-before"></div>
          </div>
          ${card.upgraded ? '' : `<div class="upgrade-arrow">➔</div>
          <div>
            <div class="upgrade-slot-label after">鍛造後 (+)</div>
            <div id="insp-slot-after"></div>
          </div>`}
          ${linkedMeta ? `<div><div class="upgrade-slot-label" style="color:#eda39a;">${linkedMeta.label}</div><div id="insp-slot-linked"></div></div>` : ''}
        </div>
        <div class="shop-inspect-actions">
          <button class="action-btn primary shop-inspect-buy-btn" ${(sold || !canAfford) ? 'disabled' : ''}>${buyLabel}</button>
          <button class="action-btn" onclick="closeCardModal()">↩️ 返回商店</button>
        </div>
      </div>`;
    document.getElementById('insp-slot-before').appendChild(buildCardElement(card, null, true, -1, false, null, true));
    document.getElementById('insp-slot-after')?.appendChild(buildCardElement(after, null, true, -1, false, null, true));
    if (linkedMeta) {
      document.getElementById('insp-slot-linked').appendChild(buildCardElement(cloneCard(linkedMeta.cardId), null, true, -1, false, null, true));
    }
  } else if (info.type === 'relic') {
    const r = GAME_DATA.relics[info.rid];
    if (!r) return;
    sold = G.relics.includes(info.rid);
    buyLabel = sold ? '已擁有 ✓' : (canAfford ? `🛒 購買遺物（🪙 ${price}）` : `🪙 金幣不足（${price}）`);
    document.getElementById('modal-title').textContent = `🛍️ 商店遺物資訊：${r.name}`;
    stage.innerHTML = `
      <div class="upgrade-compare-stage">
        ${walletHtml}
        <div class="shop-inspect-goods-card">
          <div class="shop-inspect-ico">${r.icon}</div>
          <div class="shop-inspect-meta">
            <div class="shop-inspect-name"><span>${r.name}</span><span class="relic-rar-tag rt-${r.rarity}">${RELIC_RAR_ZH[r.rarity]}</span></div>
            <div class="shop-inspect-desc">${r.desc}</div>
          </div>
        </div>
        <div class="shop-inspect-actions">
          <button class="action-btn primary shop-inspect-buy-btn" ${(sold || !canAfford) ? 'disabled' : ''}>${buyLabel}</button>
          <button class="action-btn" onclick="closeCardModal()">↩️ 返回商店</button>
        </div>
      </div>`;
  } else if (info.type === 'potion') {
    const p = GAME_DATA.potions[info.pid];
    if (!p) return;
    const maxSlots = getMaxPotionSlots();
    const usedSlots = Array.isArray(G.potions) ? G.potions.slice(0, maxSlots).filter(Boolean).length : 0;
    const beltFull = usedSlots >= maxSlots;
    sold = typeof info.pIdx === 'number' && Array.isArray(shopData.boughtPotions) && shopData.boughtPotions.includes(info.pIdx);
    extraBlocked = beltFull;
    buyLabel = sold ? '已購買 ✓' : (beltFull ? `🧪 藥水欄已滿（${usedSlots}/${maxSlots}）` : (canAfford ? `🛒 購買藥水（🪙 ${price}）` : `🪙 金幣不足（${price}）`));
    document.getElementById('modal-title').textContent = `🛍️ 商店藥水資訊：${p.name}`;
    stage.innerHTML = `
      <div class="upgrade-compare-stage">
        ${walletHtml}
        <div class="shop-inspect-goods-card">
          <div class="shop-inspect-ico">${getPotionSVG(p)}</div>
          <div class="shop-inspect-meta">
            <div class="shop-inspect-name"><span>${p.name}</span><span class="pot-rar-tag pt-${p.rarity}">${POTION_RAR_ZH[p.rarity]}</span></div>
            <div class="shop-inspect-desc">${p.desc}<br><span style="color:var(--sts-muted);font-size:0.84rem;">藥水欄狀態：${usedSlots} / ${maxSlots}${beltFull ? '（已滿，請先使用或丟棄藥水）' : ''}</span></div>
          </div>
        </div>
        <div class="shop-inspect-actions">
          <button class="action-btn primary shop-inspect-buy-btn" ${(sold || extraBlocked || !canAfford) ? 'disabled' : ''}>${buyLabel}</button>
          <button class="action-btn" onclick="closeCardModal()">↩️ 返回商店</button>
        </div>
      </div>`;
  } else if (info.type === 'remove') {
    sold = !!shopData.removed;
    const remCnt = G.shopRemoveCount || 0;
    buyLabel = sold ? '本層已使用 ✓' : (canAfford ? `✂️ 移除 1 張卡牌（🪙 ${price}）` : `🪙 金幣不足（${price}）`);
    document.getElementById('modal-title').textContent = '🛍️ 商店服務資訊：卡牌移除服務';
    stage.innerHTML = `
      <div class="upgrade-compare-stage">
        ${walletHtml}
        <div class="shop-inspect-goods-card">
          <div class="shop-inspect-ico">✂️</div>
          <div class="shop-inspect-meta">
            <div class="shop-inspect-name"><span>卡牌移除服務</span></div>
            <div class="shop-inspect-desc">從你的牌組中永久移除 1 張卡牌，精簡牌組循環。<br><span style="color:var(--sts-muted);font-size:0.84rem;">每間商店限用 1 次（本局已移除 ${remCnt} 次，下次費用 +25 金幣）。</span></div>
          </div>
        </div>
        <div class="shop-inspect-actions">
          <button class="action-btn primary shop-inspect-buy-btn" ${(sold || !canAfford) ? 'disabled' : ''}>${buyLabel}</button>
          <button class="action-btn" onclick="closeCardModal()">↩️ 返回商店</button>
        </div>
      </div>`;
  }

  const buyBtn = stage.querySelector('.shop-inspect-buy-btn');
  if (buyBtn && !buyBtn.disabled && typeof info.onBuy === 'function') {
    buyBtn.onclick = () => info.onBuy();
  }
  document.getElementById('card-modal').classList.add('open');
}

function openShopCardInspect(cid) {
  const shopData = (G && G._shopData) ? G._shopData : null;
  const c = GAME_DATA.cards[cid];
  let globalIdx = -1, isSale = false, normalPrice = c ? applyShopDiscount(getCardShopPrice(c)) : 0, price = normalPrice;
  if (shopData) {
    const allIds = [...(shopData.classIds || []), ...(shopData.colorlessIds || [])];
    globalIdx = allIds.indexOf(cid);
    isSale = (typeof shopData.saleCardIdx === 'number' && globalIdx === shopData.saleCardIdx);
    price = isSale ? Math.max(10, Math.round(normalPrice * 0.5)) : normalPrice;
  }
  openShopItemInspect({
    type: 'card', cid, globalIdx, isSale, normalPrice, price,
    onBuy: () => {
      if (!G || !G._shopData || globalIdx < 0) return false;
      if (G._shopData.boughtCards.includes(globalIdx) || G.gold < price) return false;
      const boughtCard = makeOfferedCard(cid, G._shopData.upgradedIds);
      G.gold -= price; addCardToDeck(boughtCard);
      G._shopData.boughtCards.push(globalIdx);
      closeCardModal();
      updateTopBar();
      renderShop();
      spawnCardToDeckFly(boughtCard, { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 });
      return true;
    }
  });
}

function shopRemoveCard() {
  const remPrice = getShopRemovePrice();
  if (G.gold < remPrice || (G._shopData && G._shopData.removed)) return;
  openRemoveCardModal(() => {
    G.gold -= remPrice;
    G.shopRemoveCount = (G.shopRemoveCount || 0) + 1;
    if (G._shopData) G._shopData.removed = true;
    updateTopBar();
    renderShop();
  }, false);
}

// 事件選項對應固定獎勵卡牌與事件遺物的即時預覽對照表
const EVENT_ACTION_CARD_PREVIEW = {
  get_rc4:      'uni_u_rc4',
  get_otp:      'uni_r_otp',
  get_sig_heal: 'uni_c_sig',
  get_rsa_9:    'uni_r_rsa',
  swap_pad:     'uni_c_pad',
  hc_guild_supply: 'uni_c_pad',
  ghost_accept: 'evc_apparition',
  vamp_accept:  'evc_bite',
  vamp_sample:  'evc_bite',
  jax_card:     'evc_jax',
  stone_dagger: 'evc_ritual_dagger'
};
const EVENT_ACTION_RELIC_PREVIEW = {
  get_bloodkey:    'rel_bloodkey',
  get_mirror:      'rel_mirror',
  hc_mirror_relic: 'rel_mirror',
  get_cipher_tome: 'rel_cipher_tome',
  gi_take_hp:      'rel_golden_idol',
  gi_take_maxhp:   'rel_golden_idol',
  tome_necro:      'rel_necronomicon',
  tome_ench:       'rel_enchiridion',
  jax_mutagen:     'rel_mutagen',
  mush_stomp:      'rel_odd_mushroom',
  stone_mask:      'rel_red_mask',
  poodle_adopt:    'rel_black_poodle',
  fear_brave:      'rel_brave_proof'
};
const EVENT_CURSE_BY_ACTION = {
  get_bloodkey: 'cur_packet_echo',
  get_mirror: 'cur_latency',
  neutral_heal: 'cur_integrity_break',
  up1_gold40: 'cur_heat_damage',
  get_rc4: 'cur_malformed',
  get_otp: 'cur_overcommit',
  gold_75: 'cur_dead_payload',
  get_rsa_9: 'cur_residual_load',
  bf_box: 'cur_residual_load',
  serp_gold: 'cur_latency',
  hc_foundry_steal: 'cur_latency',
  mush_eat: 'cur_integrity_break',
  hc_cellar_drink: 'cur_integrity_break',
  fear_leave: 'cur_weakling_proof'
};
const EVENT_GOLD_COSTS = {
  upgrade_2: 30, forge_pick_45: 45, buy_relic_75: 75, transform_40: 40, serp_remove: 50, stone_mask: 60,
  hc_fountain_wish: 25, hc_tavern_gamble: 35, hc_apoth_heal: 40, hc_mirror_relic: 45, hc_beggar_remove: 45
};
const EVENT_HP_COSTS = {
  get_bloodkey: 8, get_otp: 6, get_cipher_tome: 5, get_rsa_9: 9, gi_take_hp: 12, ghost_potion: 7,
  vamp_sample: 6, tome_necro: 14, tome_ench: 9, mush_stomp: 10, stone_dagger: 7,
  hc_fountain_grab: 6, hc_foundry_forge: 6, hc_apoth_brew: 7, hc_mirror_dup: 7, hc_banquet_toast: 6
};

function eventUnavailable(act) {
  if (G.gold < (EVENT_GOLD_COSTS[act] || 0)) return '金幣不足';
  if (G.hp <= (EVENT_HP_COSTS[act] || 0)) return '生命值不足';
  if (['upgrade_2', 'forge_pick_45', 'lw_upgrade', 'hc_foundry_forge'].includes(act) &&
      !G.deck.some(card => !card.upgraded && card.type !== 'status' && card.type !== 'curse')) return '沒有可升級的牌';
  if (['transform_40', 'remove_card', 'swap_pad', 'serp_remove', 'lw_transform', 'jax_transform2', 'hc_market_sell', 'hc_beggar_remove'].includes(act) &&
      !G.deck.some(card => !card.eternal && card.type !== 'status')) return '沒有可選的牌';
  if (act === 'hc_mirror_dup' && !G.deck.some(card => card.type !== 'status' && card.type !== 'curse')) return '沒有可複製的牌';
  return '';
}

function showEventCardHoverPreview(cardId, anchorEl) {
  const pop = document.getElementById('ev-hover-card-pop');
  if (!pop || !GAME_DATA.cards[cardId]) return;
  const card = cloneCard(cardId);
  pop.innerHTML = '<div style="font-size:0.78rem;font-weight:800;color:#fde047;">🃏 獎勵卡牌預覽</div>';
  pop.appendChild(buildCardElement(card, null, true));
  pop.classList.add('show');
  const r = anchorEl.getBoundingClientRect();
  const pw = 186, ph = 258;
  let left = r.right + 12;
  if (left + pw > window.innerWidth - 10) left = r.left - pw - 12;
  if (left < 10) left = 10;
  let top = Math.max(54, Math.min(r.top - 40, window.innerHeight - ph - 16));
  pop.style.left = left + 'px';
  pop.style.top = top + 'px';
}

function showEventRelicHoverPreview(relicId, anchorEl) {
  const pop = document.getElementById('ev-hover-card-pop');
  const rel = GAME_DATA.relics[relicId];
  if (!pop || !rel) return;
  pop.innerHTML = `
    <div style="width:248px;text-align:left;">
      <div style="font-size:0.76rem;font-weight:800;color:#c084fc;margin-bottom:6px;">🏺 事件遺物效果預覽</div>
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px;">
        <span style="font-size:2rem;line-height:1;">${renderRelicIcon(rel)}</span>
        <div>
          <div style="font-weight:900;font-size:0.98rem;color:#fef3c7;">${rel.name}<span class="relic-rar-tag rt-${rel.rarity}">${RELIC_RAR_ZH[rel.rarity]}</span></div>
        </div>
      </div>
      <div style="font-size:0.86rem;line-height:1.5;color:#e2e8f0;">${rel.desc}</div>
    </div>`;
  pop.classList.add('show');
  const r = anchorEl.getBoundingClientRect();
  const pw = 276, ph = pop.offsetHeight || 130;
  let left = r.right + 12;
  if (left + pw > window.innerWidth - 10) left = r.left - pw - 12;
  if (left < 10) left = 10;
  let top = Math.max(54, Math.min(r.top - 10, window.innerHeight - ph - 16));
  pop.style.left = left + 'px';
  pop.style.top = top + 'px';
}

function hideEventCardHoverPreview() {
  const pop = document.getElementById('ev-hover-card-pop');
  if (pop) pop.classList.remove('show');
}

function openEventCardPreviewModal(cardId, curseId = null) {
  hideEventCardHoverPreview();
  hideInfoPopup();
  const mainCard = cardId && GAME_DATA.cards[cardId] ? cloneCard(cardId) : null;
  const curseCard = curseId && GAME_DATA.cards[curseId] ? cloneCard(curseId) : null;
  if (!mainCard && !curseCard) return;

  pileModalContext = null;
  modalMandatory = false;
  document.getElementById('modal-close-btn').style.display = 'inline-block';
  document.getElementById('modal-cards').style.display = 'none';
  document.getElementById('modal-footer').classList.remove('show');
  const stage = document.getElementById('modal-forge-preview');
  stage.style.display = 'block';

  if (mainCard) {
    const canUpg = mainCard.type !== 'status' && mainCard.type !== 'curse';
    const after = canUpg ? makeUpgradedPreview(mainCard) : null;
    const diffTxt = after ? describeUpgradeDiff(mainCard, after) : '';
    const linkedMeta = CARD_LINKED_PREVIEW[mainCard.special] || null;
    document.getElementById('modal-title').textContent = `🃏 事件卡牌預覽：${mainCard.name}`;
    stage.innerHTML = `
      <div class="upgrade-compare-stage">
        ${diffTxt ? `<div class="upgrade-diff-badge">✨ 鍛造強化：${diffTxt}</div>` : ''}
        <div class="upgrade-compare-cards">
          <div>
            <div class="upgrade-slot-label">${canUpg ? '獲得卡牌（鍛造前）' : '獲得卡牌'}</div>
            <div id="insp-slot-before"></div>
          </div>
          ${after ? `<div class="upgrade-arrow">➔</div><div><div class="upgrade-slot-label after">鍛造後 (+)</div><div id="insp-slot-after"></div></div>` : ''}
          ${linkedMeta ? `<div><div class="upgrade-slot-label" style="color:#eda39a;">${linkedMeta.label}</div><div id="insp-slot-linked"></div></div>` : ''}
          ${curseCard ? `<div><div class="upgrade-slot-label" style="color:#eda39a;">附帶詛咒</div><div class="ev-prev-curse-slot"></div></div>` : ''}
        </div>
        <button class="action-btn primary" onclick="closeCardModal()">↩️ 返回事件</button>
      </div>`;
    document.getElementById('insp-slot-before').appendChild(buildCardElement(mainCard, null, true, -1, false, null, true));
    if (after) document.getElementById('insp-slot-after').appendChild(buildCardElement(after, null, true, -1, false, null, true));
    if (linkedMeta) document.getElementById('insp-slot-linked').appendChild(buildCardElement(cloneCard(linkedMeta.cardId), null, true, -1, false, null, true));
    if (curseCard) {
      const cs = stage.querySelector('.ev-prev-curse-slot');
      if (cs) cs.appendChild(buildCardElement(curseCard, null, true, -1, false, null, true));
    }
  } else {
    document.getElementById('modal-title').textContent = `💀 事件詛咒預覽：${curseCard.name}`;
    stage.innerHTML = `
      <div class="upgrade-compare-stage">
        <div class="upgrade-compare-cards">
          <div>
            <div class="upgrade-slot-label" style="color:#eda39a;">將加入牌組的詛咒</div>
            <div id="insp-slot-before"></div>
          </div>
        </div>
        <button class="action-btn primary" onclick="closeCardModal()">↩️ 返回事件</button>
      </div>`;
    document.getElementById('insp-slot-before').appendChild(buildCardElement(curseCard, null, true, -1, false, null, true));
  }
  document.getElementById('card-modal').classList.add('open');
}

function openEventRelicPreviewModal(relicId, curseId = null) {
  hideEventCardHoverPreview();
  hideInfoPopup();
  const rel = GAME_DATA.relics[relicId];
  if (!rel) return;
  const curseCard = curseId && GAME_DATA.cards[curseId] ? cloneCard(curseId) : null;
  pileModalContext = null;
  modalMandatory = false;
  document.getElementById('modal-title').textContent = `🏺 事件遺物預覽：${rel.name}`;
  document.getElementById('modal-close-btn').style.display = 'inline-block';
  document.getElementById('modal-cards').style.display = 'none';
  document.getElementById('modal-footer').classList.remove('show');
  const stage = document.getElementById('modal-forge-preview');
  stage.style.display = 'block';
  stage.innerHTML = `
    <div class="upgrade-compare-stage">
      <div class="shop-inspect-goods-card">
        <div class="shop-inspect-ico">${renderRelicIcon(rel)}</div>
        <div class="shop-inspect-meta">
          <div class="shop-inspect-name"><span>${rel.name}</span><span class="relic-rar-tag rt-${rel.rarity}">${RELIC_RAR_ZH[rel.rarity]}</span></div>
          <div class="shop-inspect-desc">${rel.desc}</div>
        </div>
      </div>
      ${curseCard ? `<div class="upgrade-compare-cards"><div><div class="upgrade-slot-label" style="color:#eda39a;">附帶詛咒</div><div class="ev-prev-curse-slot"></div></div></div>` : ''}
      <button class="action-btn primary" onclick="closeCardModal()">↩️ 返回事件</button>
    </div>`;
  if (curseCard) {
    const cs = stage.querySelector('.ev-prev-curse-slot');
    if (cs) cs.appendChild(buildCardElement(curseCard, null, true, -1, false, null, true));
  }
  document.getElementById('card-modal').classList.add('open');
}

function openEventFromId(evId, doSave = false, eventSeed = null) {
  const ev = GAME_DATA.events.find(e => e.id === evId) || GAME_DATA.events[0];
  hideEventCardHoverPreview();
  G.eventSeed = eventSeed || ((G.floor * 2654435761 + GAME_DATA.events.indexOf(ev) + 1) >>> 0);
  document.getElementById('ev-title').textContent = ev.title;
  document.getElementById('ev-cg-frame').innerHTML = getEventCGSVG(ev.id);
  const hasCardPreview = ev.opts.some(o => EVENT_ACTION_CARD_PREVIEW[o.a] || EVENT_CURSE_BY_ACTION[o.a]);
  const hasRelicPreview = ev.opts.some(o => EVENT_ACTION_RELIC_PREVIEW[o.a]);
  const storyEl = document.getElementById('ev-story');
  storyEl.textContent = ev.story;
  if (hasCardPreview || hasRelicPreview) {
    const hint = document.createElement('div');
    hint.className = 'ev-preview-hint';
    hint.textContent = hasCardPreview
      ? '💡 提示：長按選項即可「長按預覽卡牌」詳情'
      : '💡 提示：長按選項即可預覽遺物詳情';
    storyEl.appendChild(hint);
  }
  const res = document.getElementById('ev-result');
  res.style.display = 'none';
  res.innerHTML = '';
  const opts = document.getElementById('ev-opts');
  opts.style.display = 'flex';
  opts.innerHTML = '';

  const eventOptions = ev.id === 'ev_royal_bath' && G.bathVisits > 0 ? [
    { t: '繼續泡澡', s: '最大生命 +' + (2 + G.bathVisits) + '，失去 ' + (6 + G.bathVisits) + ' 點生命', a: 'bath_soak' },
    { t: '離開浴場', s: '', a: 'leave' }
  ] : ev.opts.filter(option => option.a);
  eventOptions.forEach(o => {
    const b = document.createElement('button');
    b.className = 'sts-choice-bar';
    const previewCid = EVENT_ACTION_CARD_PREVIEW[o.a];
    const previewRid = EVENT_ACTION_RELIC_PREVIEW[o.a];
    const previewRel = previewRid ? GAME_DATA.relics[previewRid] : null;
    const curse = GAME_DATA.cards[EVENT_CURSE_BY_ACTION[o.a]];
    const unavailable = eventUnavailable(o.a);
    const previewTag = previewCid
      ? '<span class="ev-choice-preview-tag">🔍 長按預覽卡牌</span>'
      : (previewRel
          ? '<span class="ev-choice-preview-tag" style="color:#e9d5ff;background:rgba(107,33,168,0.45);border-color:rgba(192,132,252,0.55);">🏺 長按預覽遺物</span>'
          : (curse ? '<span class="ev-choice-preview-tag" style="color:#f5bfb8;background:rgba(128,28,36,0.5);border-color:rgba(217,118,118,0.6);">💀 長按預覽卡牌</span>' : ''));
    const relicSubLine = previewRel
      ? `<div style="margin-top:5px;font-size:0.82rem;font-weight:600;color:#d4c6ab;line-height:1.4;">${renderRelicIcon(previewRel)} ${previewRel.name}：${previewRel.desc}</div>`
      : '';
    b.innerHTML = `<div>[ ${o.t} ] <span style="color:#9ad2e3;font-size:0.86rem;margin-left:6px;">${o.s}</span>${previewTag}</div>${relicSubLine}`;
    if (unavailable) {
      b.classList.add('is-unavailable');
      b.dataset.unavailable = '1';
      b.append(`（${unavailable}）`);
    }
    if (curse) {
      const cost = document.createElement('div');
      cost.className = 'ev-curse-cost';
      const detail = curse.innate ? '必在起始手牌。'
        : curse.ethereal ? '留在手中時於回合末消耗。'
        : curse.desc.replace(/^無法打出。(?=.)/, '');
      cost.textContent = `附帶詛咒【${curse.name}】 · ${detail}`;
      b.appendChild(cost);
    }
    if (previewCid) {
      b.addEventListener('mouseenter', () => showEventCardHoverPreview(previewCid, b));
      b.addEventListener('mouseleave', hideEventCardHoverPreview);
      bindShopLongPress(b, () => openEventCardPreviewModal(previewCid, curse ? curse.id : null));
    } else if (previewRid) {
      b.addEventListener('mouseenter', () => showEventRelicHoverPreview(previewRid, b));
      b.addEventListener('mouseleave', hideEventCardHoverPreview);
      bindShopLongPress(b, () => openEventRelicPreviewModal(previewRid, curse ? curse.id : null));
    } else if (curse) {
      b.addEventListener('mouseenter', () => showEventCardHoverPreview(curse.id, b));
      b.addEventListener('mouseleave', hideEventCardHoverPreview);
      bindShopLongPress(b, () => openEventCardPreviewModal(null, curse.id));
    }
    b.onclick = () => {
      if (unavailable) return;
      hideEventCardHoverPreview();
      runEventAction(o.a);
    };
    opts.appendChild(b);
  });
  if (!opts.querySelector('button:not([data-unavailable="1"])')) {
    const leave = document.createElement('button');
    leave.className = 'sts-choice-bar';
    leave.textContent = '離開';
    leave.onclick = () => runEventAction('leave');
    opts.appendChild(leave);
  }
  if (doSave) saveFloorSnapshot('event', { eventId: ev.id, eventSeed: G.eventSeed });
  showScreen('scr-event');
}

function showEventResult(msg, previewCards = []) {
  updateTopBar();
  document.getElementById('ev-opts').innerHTML = '';
  const res = document.getElementById('ev-result');
  res.style.display = 'block';
  res.innerHTML = `<p style="font-size:1.04rem;color:#86efac;margin-bottom:12px;line-height:1.5;">${msg}</p>`;
  if (previewCards.length > 0) {
    const row = document.createElement('div');
    row.className = 'ev-reward-cards';
    previewCards.forEach(c => row.appendChild(buildCardElement(c, null, true)));
    res.appendChild(row);
  }
  const nextBtn = document.createElement('button');
  nextBtn.className = 'action-btn primary';
  nextBtn.textContent = '繼續前進 →';
  nextBtn.onclick = finishNode;
  res.appendChild(nextBtn);
}

function runEventAction(act) {
  if (eventUnavailable(act)) return;
  let msg = '你平靜地離開了此地。';
  let previewCards = [];
  let upgradePairs = [];
  const mirrorBonus = G.relics.includes('rel_mirror') ? 35 : 0;
  const rng = createSeededRng(G.eventSeed || 1);

  if (act === 'poodle_adopt') {
    grantRelic('rel_black_poodle');
    showEventResult('黑貴賓甩了甩尾巴，跟在你身後。');
    return;
  }
  if (act === 'poodle_fight') {
    const room = createEncounterRoomData('elite', 1, 'en_black_poodle');
    saveFloorSnapshot('combat', room);
    startCombatFromSnapshot(room);
    return;
  }
  if (act === 'bath_soak') {
    const visits = G.bathVisits || 0;
    G.maxHp += 2 + visits;
    G.hp = Math.max(0, G.hp - 6 - visits);
    G.bathVisits = visits + 1;
    updateTopBar();
    if (G.hp <= 0) showEnding(false);
    else openEventFromId('ev_royal_bath', true, G.eventSeed);
    return;
  }
  if (act === 'bath_drink' || act === 'post_rest') {
    const heal = act === 'bath_drink' ? Math.round(G.maxHp * 0.20) : 6;
    const restored = Math.min(heal, G.maxHp - G.hp);
    G.hp += restored;
    showEventResult('回復 ' + restored + ' 點生命。');
    return;
  }
  if (act === 'post_potion') {
    const potion = rollPotionByRarity();
    showEventResult(potion && addPotionToBelt(potion.id) ? '你找到一瓶【' + potion.name + '】。' : '藥水欄已滿。');
    return;
  }
  if (act === 'fear_jump') {
    enterHiddenTrialAct();
    return;
  }
  if (act === 'fear_brave') {
    const loss = Math.floor(G.hp / 2);
    G.hp -= loss;
    grantRelic('rel_brave_proof');
    showEventResult('失去 ' + loss + ' 點生命，獲得【勇者的證明】。');
    return;
  }
  if (act === 'fear_leave') {
    G.gold += 67;
    const curse = addCardToDeck(cloneCard('cur_weakling_proof'));
    showEventResult('你撿起 67 金幣。關門時，一張【弱者的證明】悄悄滑入牌組。', [curse]);
    return;
  }
  if (act === 'remove_card') {
    openRemoveCardModal(() => {
      showEventResult('已將 1 張牌投入古老熔爐，從牌組中永久移除！');
    }, false);
    return;
  }
  if (act === 'pick_colorless_3') {
    const ids = rollColorlessCards(3, { common: 25, uncommon: 50, rare: 25 }, rng);
    markCardsSeen(ids);
    const objs = ids.map(id => cloneCard(id));
    openCustomCardModal('⚪ 從 3 張無色卡中挑選 1 張加入牌組', objs, picked => {
      addCardToDeck(picked);
      closeCardModal();
      spawnCardToDeckFly(picked);
      showEventResult(`將無色卡【${picked.name}】加入了牌組！`, [picked]);
    }, false, true);
    return;
  }
  if (act === 'forge_pick_45') {
    if (G.gold < 45) {
      showEventResult('金幣不足 45，神諭的晶眼緩緩闔上。');
      return;
    }
    const list = G.deck.filter(c => !c.upgraded && c.type !== 'status' && c.type !== 'curse');
    if (list.length === 0) {
      showEventResult('牌組中已沒有可升級的卡牌。');
      return;
    }
    openCustomCardModal('⚒️ 選擇 1 張牌進行神諭鍛造（花費 45 金幣）', list, async c => {
      const beforeSnap = Object.assign({}, c);
      G.gold -= 45;
      upgradeCardObj(c);
      closeCardModal();
      await playCardUpgradeAnim([{ before: beforeSnap, after: c }], '⚒️ 神諭鍛造完成！');
      showEventResult(`花費 45 金幣，成功鍛造【${c.name}】！`, [c]);
    }, false, false);
    return;
  }
  if (act === 'transform_40' || act === 'lw_transform') {
    const cost = EVENT_GOLD_COSTS[act] || 0;
    const eligible = G.deck.filter(card => !card.eternal && card.type !== 'status');
    openCustomCardModal(cost > 0 ? `選一張牌重編（${cost} 金幣）` : '🔮 選擇 1 張牌進行重塑轉化', eligible, picked => {
      const candidates = availableCardTemplates().filter(card =>
        card.hero === picked.hero && card.id !== picked.id && card.rarity !== 'starter' && card.rarity !== 'event' && !card.eternal
      );
      const next = candidates[Math.floor(rng() * candidates.length)];
      if (!next) { closeCardModal(); showEventResult('找不到合適的轉化目標。'); return; }
      const card = cloneCard(next.id);
      if (cost > 0) G.gold -= cost;
      G.deck[G.deck.indexOf(picked)] = prepareAcquiredCard(card);
      markCardsSeen([card.id]);
      closeCardModal();
      spawnCardToDeckFly(card);
      showEventResult(`【${picked.name}】已轉化為【${card.name}】。`, [card]);
    }, false, false);
    return;
  }
  if (act === 'lw_upgrade') {
    const list = G.deck.filter(c => !c.upgraded && c.type !== 'status' && c.type !== 'curse');
    openCustomCardModal('⚒️ 選擇 1 張牌進行活牆精進升級', list, async c => {
      const beforeSnap = Object.assign({}, c);
      upgradeCardObj(c);
      closeCardModal();
      await playCardUpgradeAnim([{ before: beforeSnap, after: c }], '⚒️ 活牆精進鍛造！');
      showEventResult(`在活體防火牆的注視下，成功鍛造【${c.name}】！`, [c]);
    }, false, false);
    return;
  }
  if (act === 'serp_remove') {
    openRemoveCardModal(() => {
      G.gold -= EVENT_GOLD_COSTS[act];
      showEventResult('支付 50 金幣切斷協議，從牌組中永久移除了 1 張牌！');
    }, false);
    return;
  }
  if (act === 'swap_pad') {
    openRemoveCardModal(() => {
      markCardsSeen(['uni_c_pad']);
      const card = cloneCard('uni_c_pad');
      addCardToDeck(card);
      spawnCardToDeckFly(card);
      showEventResult(`移除 1 張舊牌，並獲得無色卡【${card.name}】！`, [card]);
    }, false);
    return;
  }

  if (act === 'get_bloodkey') {
    G.hp -= EVENT_HP_COSTS[act];
    if (!G.relics.includes('rel_bloodkey')) {
      G.relics.push('rel_bloodkey'); markRelicsSeen(['rel_bloodkey']);
      msg = '失去 8 生命，獲得事件遺物【🩸 血契密鑰】！';
    } else {
      const got = rollRelicByRarity({ common: 30, uncommon: 45, rare: 25 }, rng);
      if (got) { grantRelic(got.id); msg = `失去 8 生命，獲得遺物【${got.icon} ${got.name}】！`; }
    }
  } else if (act === 'get_mirror') {
    const gAdd = applyAscGoldGain(40 + mirrorBonus);
    G.gold += gAdd;
    if (!G.relics.includes('rel_mirror')) {
      G.relics.push('rel_mirror'); markRelicsSeen(['rel_mirror']);
      msg = `獲得事件遺物【🪞 魔鏡雜湊】與 ${gAdd} 金幣！`;
    } else {
      msg = `獲得 ${gAdd} 金幣！`;
    }
  } else if (act === 'upgrade_2') {
    G.gold -= EVENT_GOLD_COSTS[act];
    const ups = shuffle(G.deck.filter(c => !c.upgraded && c.type !== 'status' && c.type !== 'curse'), rng).slice(0, 2);
    ups.forEach(c => {
      const beforeSnap = Object.assign({}, c);
      upgradeCardObj(c);
      upgradePairs.push({ before: beforeSnap, after: c });
    });
    previewCards = ups;
    msg = ups.length > 0 ? `隨機升級了 ${ups.length} 張卡牌！` : '所有卡牌皆已升級。';
  } else if (act === 'neutral_heal') {
    const cid = rollColorlessCards(1, { common: 25, uncommon: 50, rare: 25 }, rng)[0];
    markCardsSeen([cid]);
    const card = cloneCard(cid);
    addCardToDeck(card); G.hp = Math.min(G.maxHp, G.hp + 8);
    previewCards = [card];
    msg = `獲得無色卡【${card.name}】並回復 8 生命！`;
  }
  else if (act === 'heal_16') { G.hp = Math.min(G.maxHp, G.hp + 16); msg = '回復了 16 點生命。'; }
  else if (act === 'heal_12') { G.hp = Math.min(G.maxHp, G.hp + 12); msg = '回復了 12 點生命。'; }
  else if (act === 'get_cipher_tome') {
    G.hp -= EVENT_HP_COSTS[act];
    if (!G.relics.includes('rel_cipher_tome')) {
      G.relics.push('rel_cipher_tome'); markRelicsSeen(['rel_cipher_tome']);
      msg = '失去 5 生命，獲得事件遺物【📘 古密典殘頁】！';
    } else {
      const got = rollRelicByRarity({ common: 40, uncommon: 45, rare: 15 }, rng);
      if (got) { grantRelic(got.id); msg = `失去 5 生命，獲得遺物【${got.icon} ${got.name}】！`; }
    }
  } else if (act === 'maxhp_5') { G.maxHp += 5; G.hp += 5; msg = '最大生命提升了 5 點！'; }
  else if (act === 'gold_75') {
    const gAdd = applyAscGoldGain(75 + mirrorBonus);
    G.gold += gAdd;
    msg = `獲得 ${gAdd} 金幣！`;
  } else if (act === 'up1_gold40') {
    const gAdd = applyAscGoldGain(25 + mirrorBonus);
    G.gold += gAdd;
    const up = shuffle(G.deck.filter(c => !c.upgraded && c.type !== 'status' && c.type !== 'curse'), rng)[0];
    if (up) {
      const beforeSnap = Object.assign({}, up);
      upgradeCardObj(up);
      upgradePairs.push({ before: beforeSnap, after: up });
      previewCards = [up];
    }
    msg = up ? `獲得 ${gAdd} 金幣並升級了 1 張牌！` : `獲得 ${gAdd} 金幣！`;
  } else if (act === 'buy_relic_75') {
    const got = rollRelicByRarity({ common: 65, uncommon: 30, rare: 5 }, rng);
    if (got) {
      G.gold -= EVENT_GOLD_COSTS[act];
      grantRelic(got.id);
      msg = `花費 75 金幣購得【${got.icon} ${got.name}】：${got.desc}`;
    } else msg = '商販的遺物已經售完。';
  } else if (act === 'get_rc4') {
    const gAdd = applyAscGoldGain(25 + mirrorBonus);
    markCardsSeen(['uni_u_rc4']);
    const card = cloneCard('uni_u_rc4');
    addCardToDeck(card); G.gold += gAdd;
    previewCards = [card];
    msg = `獲得無色卡【${card.name}】與 ${gAdd} 金幣！`;
  } else if (act === 'get_otp') {
    G.hp -= EVENT_HP_COSTS[act];
    markCardsSeen(['uni_r_otp']);
    const card = cloneCard('uni_r_otp');
    addCardToDeck(card);
    previewCards = [card];
    msg = `失去 6 生命，獲得無色金卡【${card.name}】！`;
  } else if (act === 'get_sig_heal') {
    markCardsSeen(['uni_c_sig']);
    const card = cloneCard('uni_c_sig');
    addCardToDeck(card); G.hp = Math.min(G.maxHp, G.hp + 8);
    previewCards = [card];
    msg = `獲得無色卡【${card.name}】並回復 8 生命！`;
  } else if (act === 'maxhp_relic') {
    G.maxHp = Math.max(20, G.maxHp - 5); G.hp = Math.min(G.hp, G.maxHp);
    const got = rollRelicByRarity({ common: 0, uncommon: 60, rare: 40 }, rng);
    if (got) {
      grantRelic(got.id);
      msg = `最大生命 -5，獲得遺物【${got.icon} ${got.name}】：${got.desc}`;
    } else msg = '最大生命 -5，但已無更多可獲得的遺物。';
  } else if (act === 'get_rsa_9') {
    G.hp -= EVENT_HP_COSTS[act];
    markCardsSeen(['uni_r_rsa']);
    const card = cloneCard('uni_r_rsa');
    addCardToDeck(card);
    previewCards = [card];
    msg = `硬接重擊失去 9 生命，獲得無色金卡【${card.name}】！`;
  } else if (act === 'bf_heal') {
    const healAmt = Math.max(1, Math.round(G.maxHp * 0.33));
    G.hp = Math.min(G.maxHp, G.hp + healAmt);
    msg = `擷取修復封包，回復了 ${healAmt} 點生命！`;
  } else if (act === 'bf_maxhp') {
    G.maxHp += 5; G.hp += 5;
    msg = '吞噬擴容金鑰，最大生命永久 +5！';
  } else if (act === 'bf_box') {
    const got = rollRelicByRarity({ common: 50, uncommon: 35, rare: 15 }, rng);
    if (got) {
      grantRelic(got.id);
      msg = `撬開黑盒，獲得遺物【${got.icon} ${got.name}】：${got.desc}`;
    } else msg = '黑盒內空無一物。';
  } else if (act === 'gi_take_hp' || act === 'gi_take_maxhp') {
    let costTxt = '';
    if (act === 'gi_take_hp') {
      G.hp -= EVENT_HP_COSTS[act];
      costTxt = '硬頂機關失去 12 生命，';
    } else {
      G.maxHp = Math.max(20, G.maxHp - 6);
      G.hp = Math.min(G.hp, G.maxHp);
      costTxt = '閃避機關使最大生命 -6，';
    }
    if (!G.relics.includes('rel_golden_idol')) {
      G.relics.push('rel_golden_idol'); markRelicsSeen(['rel_golden_idol']);
      msg = `${costTxt}奪得事件遺物【🏆 黃金密鑰神像】！`;
    } else {
      const got = rollRelicByRarity({ common: 30, uncommon: 45, rare: 25 }, rng);
      msg = got ? `${costTxt}獲得遺物【${got.icon} ${got.name}】！` : `${costTxt}但石台已空。`;
      if (got) { grantRelic(got.id); }
    }
  } else if (act === 'serp_gold') {
    const gAdd = applyAscGoldGain(140 + mirrorBonus);
    G.gold += gAdd;
    msg = `簽下附加條款，獲得了 ${gAdd} 金幣！`;
  } else if (act === 'ghost_accept') {
    const loss = Math.max(1, Math.round(G.maxHp * 0.30));
    G.maxHp = Math.max(20, G.maxHp - loss);
    G.hp = Math.min(G.hp, G.maxHp);
    markCardsSeen(['evc_apparition']);
    for (let k = 0; k < 3; k++) {
      const c = cloneCard('evc_apparition');
      addCardToDeck(c);
      previewCards.push(c);
    }
    msg = `最大生命 -${loss}，獲得 3 張事件卡【👻 零知識幻影】！`;
  } else if (act === 'ghost_potion') {
    G.hp -= EVENT_HP_COSTS[act];
    if (addPotionToBelt('pot_ghost')) {
      msg = '失去 7 生命，獲得稀有藥水【幽靈瓶】！';
    } else {
      markCardsSeen(['evc_apparition']);
      const c = cloneCard('evc_apparition');
      addCardToDeck(c);
      previewCards = [c];
      msg = '失去 7 生命，因藥水欄已滿，改獲 1 張事件卡【👻 零知識幻影】！';
    }
  } else if (act === 'vamp_accept') {
    const loss = Math.max(1, Math.round(G.maxHp * 0.20));
    G.maxHp = Math.max(20, G.maxHp - loss);
    G.hp = Math.min(G.hp, G.maxHp);
    markCardsSeen(['evc_bite']);
    const starterAtkIds = new Set(['des_strike', 'tdes_enc', 'aes_sub']);
    let replaced = 0;
    G.deck = G.deck.map(c => {
      if (starterAtkIds.has(c.id)) {
        replaced++;
        const bite = prepareAcquiredCard(cloneCard('evc_bite', c.upgraded));
        previewCards.push(bite);
        return bite;
      }
      return c;
    });
    if (replaced === 0) {
      for (let k = 0; k < 3; k++) {
        const bite = cloneCard('evc_bite');
        addCardToDeck(bite);
        previewCards.push(bite);
      }
      msg = `最大生命 -${loss}，獲得 3 張事件卡【🩸 流量噬咬】！`;
    } else {
      previewCards = previewCards.slice(0, 3);
      msg = `最大生命 -${loss}，將牌組中 ${replaced} 張初始攻擊牌全數轉化為【🩸 流量噬咬】！`;
    }
  } else if (act === 'vamp_sample') {
    G.hp -= EVENT_HP_COSTS[act];
    markCardsSeen(['evc_bite']);
    const c = cloneCard('evc_bite');
    addCardToDeck(c);
    previewCards = [c];
    msg = '失去 6 生命，獲得事件卡【🩸 流量噬咬】！';
  } else if (act === 'tome_necro' || act === 'tome_ench') {
    G.hp -= EVENT_HP_COSTS[act];
    const targetRel = act === 'tome_necro' ? 'rel_necronomicon' : 'rel_enchiridion';
    const relObj = GAME_DATA.relics[targetRel];
    if (!G.relics.includes(targetRel)) {
      G.relics.push(targetRel); markRelicsSeen([targetRel]);
      msg = `失去 ${EVENT_HP_COSTS[act]} 生命，獲得事件遺物【${relObj.icon} ${relObj.name}】！`;
    } else {
      const got = rollRelicByRarity({ common: 0, uncommon: 40, rare: 60 }, rng);
      msg = got ? `失去 ${EVENT_HP_COSTS[act]} 生命，獲得遺物【${got.icon} ${got.name}】！` : '手冊已化為灰燼。';
      if (got) { grantRelic(got.id); }
    }
  } else if (act === 'jax_card') {
    markCardsSeen(['evc_jax']);
    const c = cloneCard('evc_jax');
    addCardToDeck(c);
    previewCards = [c];
    msg = '獲得事件卡【⚡ 超頻注入】！';
  } else if (act === 'jax_transform2') {
    const elig = shuffle(G.deck.filter(c => !c.eternal && c.type !== 'status'), rng).slice(0, 2);
    const names = [];
    elig.forEach(picked => {
      const candidates = availableCardTemplates().filter(card =>
        card.hero === picked.hero && card.id !== picked.id && card.rarity !== 'starter' && card.rarity !== 'event' && !card.eternal
      );
      if (candidates.length > 0) {
        const next = candidates[Math.floor(rng() * candidates.length)];
        const newCard = cloneCard(next.id);
        G.deck[G.deck.indexOf(picked)] = prepareAcquiredCard(newCard);
        markCardsSeen([newCard.id]);
        previewCards.push(newCard);
        names.push(`【${picked.name}】→【${newCard.name}】`);
      }
    });
    msg = names.length > 0 ? `結構重組完成：${names.join('、')}！` : '沒有可重組的卡牌。';
  } else if (act === 'jax_mutagen') {
    if (!G.relics.includes('rel_mutagen')) {
      G.relics.push('rel_mutagen'); markRelicsSeen(['rel_mutagen']);
      msg = '植入成功！獲得事件遺物【🧬 突變強化核】！';
    } else {
      const got = rollRelicByRarity({ common: 25, uncommon: 50, rare: 25 }, rng);
      msg = got ? `獲得遺物【${got.icon} ${got.name}】！` : '突變體已達上限。';
      if (got) { grantRelic(got.id); }
    }
  } else if (act === 'mush_stomp') {
    G.hp -= EVENT_HP_COSTS[act];
    if (!G.relics.includes('rel_odd_mushroom')) {
      G.relics.push('rel_odd_mushroom'); markRelicsSeen(['rel_odd_mushroom']);
      msg = '失去 10 生命踩碎菌核，獲得事件遺物【🍄 異常抗性菌核】！';
    } else {
      const got = rollRelicByRarity({ common: 30, uncommon: 50, rare: 20 }, rng);
      msg = got ? `失去 10 生命，獲得遺物【${got.icon} ${got.name}】！` : '失去 10 生命，菌叢已散去。';
      if (got) { grantRelic(got.id); }
    }
  } else if (act === 'mush_eat') {
    const healAmt = Math.max(1, Math.round(G.maxHp * 0.25));
    G.hp = Math.min(G.maxHp, G.hp + healAmt);
    msg = `吞食螢光菌絲，回復了 ${healAmt} 點生命！`;
  } else if (act === 'stone_dagger') {
    G.hp -= EVENT_HP_COSTS[act];
    markCardsSeen(['evc_ritual_dagger']);
    const c = cloneCard('evc_ritual_dagger');
    addCardToDeck(c);
    previewCards = [c];
    msg = '失去 7 生命，從記憶方碑凝聚出事件卡【🗡️ 儀式密刃】！';
  } else if (act === 'stone_mask') {
    G.gold -= EVENT_GOLD_COSTS[act];
    if (!G.relics.includes('rel_red_mask')) {
      G.relics.push('rel_red_mask'); markRelicsSeen(['rel_red_mask']);
      msg = '花費 60 金幣刻印協定，獲得事件遺物【🎭 赤紅加密面具】！';
    } else {
      const got = rollRelicByRarity({ common: 25, uncommon: 50, rare: 25 }, rng);
      msg = got ? `花費 60 金幣，獲得遺物【${got.icon} ${got.name}】！` : '花費 60 金幣，但協定已完整。';
      if (got) { grantRelic(got.id); }
    }
  } else if (act === 'hc_fountain_wish') {
    G.gold -= EVENT_GOLD_COSTS[act];
    const p = rollPotionByRarity();
    const gotP = p && addPotionToBelt(p.id);
    const upPool = shuffle(G.deck.filter(c => !c.upgraded && c.type !== 'status' && c.type !== 'curse'), rng);
    if (upPool.length > 0) {
      const before = { ...upPool[0] };
      upgradeCardObj(upPool[0]);
      upgradePairs.push({ before, after: upPool[0] });
      previewCards.push(upPool[0]);
    }
    msg = `投下 25 金幣許願：${gotP ? `獲得藥水【${p.name}】` : '藥水欄已滿'}${upPool.length > 0 ? `，並隨機升級了【${upPool[0].name}】！` : '。'}`;
  } else if (act === 'hc_fountain_drink' || act === 'hc_cathedral_heal' || act === 'hc_cellar_drink') {
    const pct = act === 'hc_fountain_drink' ? 0.22 : (act === 'hc_cathedral_heal' ? 0.25 : 0.28);
    const healAmt = Math.max(1, Math.round(G.maxHp * pct));
    G.hp = Math.min(G.maxHp, G.hp + healAmt);
    msg = `恢復了 ${healAmt} 點生命！`;
  } else if (act === 'hc_fountain_grab') {
    G.hp -= EVENT_HP_COSTS[act];
    const gAmt = applyAscGoldGain(55 + mirrorBonus);
    G.gold += gAmt;
    msg = `失去 6 生命，從噴泉池底撈出 ${gAmt} 金幣！`;
  } else if (act === 'hc_tavern_rest') {
    const restored = Math.min(14, G.maxHp - G.hp);
    G.hp += restored;
    msg = `在明文酒館稍作歇息，回復了 ${restored} 點生命！`;
  } else if (act === 'hc_tavern_gamble') {
    G.gold -= EVENT_GOLD_COSTS[act];
    const got = rollRelicByRarity({ common: 55, uncommon: 40, rare: 5 }, rng);
    if (got) { grantRelic(got.id); msg = `花費 35 金幣擲骰獲勝，贏得遺物【${got.icon} ${got.name}】！`; }
    else { G.gold += 70; msg = '花費 35 金幣擲骰獲勝，改得 70 金幣彩金！'; }
  } else if (act === 'hc_tavern_card') {
    const heroPool = availableCardTemplates().filter(c => c.hero === G.hero.id && ['common', 'uncommon', 'rare'].includes(c.rarity));
    const picks = shuffle(heroPool, rng).slice(0, 3).map(c => cloneCard(c.id));
    markCardsSeen(picks.map(c => c.id));
    openCustomCardModal('🍺 從 3 張街頭情報卡牌挑選 1 張加入牌組', picks, picked => {
      addCardToDeck(picked);
      closeCardModal();
      spawnCardToDeckFly(picked);
      showEventResult(`交換情報成功，將【${picked.name}】加入牌組！`, [picked]);
    }, false, true);
    return;
  } else if (act === 'hc_clock_gold' || act === 'hc_archives_gold') {
    const baseG = act === 'hc_clock_gold' ? 65 : 60;
    const gAmt = applyAscGoldGain(baseG + mirrorBonus);
    G.gold += gAmt;
    msg = `搜羅整理後獲得了 ${gAmt} 金幣！`;
  } else if (act === 'hc_clock_rest') {
    const restored = Math.min(10, G.maxHp - G.hp);
    G.hp += restored;
    const upPool = shuffle(G.deck.filter(c => !c.upgraded && c.type !== 'status' && c.type !== 'curse'), rng);
    if (upPool.length > 0) {
      const before = { ...upPool[0] };
      upgradeCardObj(upPool[0]);
      upgradePairs.push({ before, after: upPool[0] });
      previewCards.push(upPool[0]);
    }
    msg = `在鐘樓靜坐回復 ${restored} 點生命${upPool.length > 0 ? `，並隨機升級了【${upPool[0].name}】！` : '！'}`;
  } else if (act === 'hc_market_sell') {
    openRemoveCardModal(() => {
      const gAmt = applyAscGoldGain(25 + mirrorBonus);
      G.gold += gAmt;
      showEventResult(`在黃昏市集典當 1 張舊牌，永久移除並獲得 ${gAmt} 金幣！`);
    }, false);
    return;
  } else if (act === 'hc_foundry_forge') {
    const list = G.deck.filter(c => !c.upgraded && c.type !== 'status' && c.type !== 'curse');
    openCustomCardModal('🔥 選擇 1 張牌於鑄幣廠鍛造升級（失去 6 生命）', list, async c => {
      const beforeSnap = Object.assign({}, c);
      G.hp = Math.max(1, G.hp - EVENT_HP_COSTS[act]);
      upgradeCardObj(c);
      closeCardModal();
      await playCardUpgradeAnim([{ before: beforeSnap, after: c }], '🔥 王家鑄幣廠鍛造！');
      showEventResult(`失去 6 生命，於鑄幣廠鍛造升級了【${c.name}】！`, [c]);
    }, false, false);
    return;
  } else if (act === 'hc_foundry_steal') {
    const gAmt = applyAscGoldGain(130 + mirrorBonus);
    G.gold += gAmt;
    msg = `暗中夾帶出價值 ${gAmt} 金幣的金錠！`;
  } else if (act === 'hc_apoth_brew') {
    G.hp -= EVENT_HP_COSTS[act];
    const gotNames = [];
    for (let k = 0; k < 2; k++) {
      const p = rollPotionByRarity();
      if (p && addPotionToBelt(p.id)) gotNames.push(`【${p.name}】`);
    }
    msg = gotNames.length > 0
      ? `失去 7 生命試飲實驗藥劑，獲得 ${gotNames.join('、')}！`
      : '失去 7 生命，但藥水欄已滿。';
  } else if (act === 'hc_apoth_heal') {
    G.gold -= EVENT_GOLD_COSTS[act];
    const healAmt = Math.max(1, Math.round(G.maxHp * 0.32));
    G.hp = Math.min(G.maxHp, G.hp + healAmt);
    msg = `花費 40 金幣飲用淨化草藥，回復了 ${healAmt} 點生命！`;
  } else if (act === 'hc_mirror_dup') {
    const dupPool = G.deck.filter(c => c.type !== 'status' && c.type !== 'curse');
    openCustomCardModal('🔮 選擇 1 張卡牌複製加入牌組（失去 7 生命）', dupPool, picked => {
      G.hp = Math.max(1, G.hp - EVENT_HP_COSTS[act]);
      const copy = cloneCard(picked.id);
      if (picked.upgraded) upgradeCardObj(copy);
      addCardToDeck(copy);
      closeCardModal();
      spawnCardToDeckFly(copy);
      showEventResult(`失去 7 生命，從水晶銀鏡複製了【${copy.name}】加入牌組！`, [copy]);
    }, false, false);
    return;
  } else if (act === 'hc_mirror_relic') {
    G.gold -= EVENT_GOLD_COSTS[act];
    if (!G.relics.includes('rel_mirror')) {
      grantRelic('rel_mirror');
      msg = '花費 45 金幣購入事件遺物【🪞 魔鏡雜湊】！';
    } else {
      const got = rollRelicByRarity({ common: 30, uncommon: 50, rare: 20 }, rng);
      if (got) { grantRelic(got.id); msg = `花費 45 金幣獲得遺物【${got.icon} ${got.name}】！`; }
      else msg = '花費 45 金幣，但魔鏡已經滿載。';
    }
  } else if (act === 'hc_beggar_remove') {
    openRemoveCardModal(() => {
      G.gold -= EVENT_GOLD_COSTS[act];
      showEventResult('施捨 45 金幣給盲眼詩人，從牌組中永久移除了 1 張牌！');
    }, false);
    return;
  } else if (act === 'hc_guild_supply') {
    const restored = Math.min(10, G.maxHp - G.hp);
    G.hp += restored;
    const c = addCardToDeck(cloneCard('uni_c_pad'));
    markCardsSeen(['uni_c_pad']);
    previewCards.push(c);
    msg = `領取公會急難補給：回復 ${restored} 點生命，並獲得無色卡【${c.name}】！`;
  } else if (act === 'hc_banquet_toast') {
    G.hp -= EVENT_HP_COSTS[act];
    G.maxHp += 6;
    G.hp = Math.min(G.maxHp, G.hp + 6);
    msg = '舉杯共飲紅酒（失去 6 生命），最大生命永久 +6！';
  }

  const curseId = EVENT_CURSE_BY_ACTION[act];
  if (curseId) {
    const curse = cloneCard(curseId);
    addCardToDeck(curse);
    markCardsSeen([curseId]);
    previewCards.push(curse);
    msg += ` 詛咒【${curse.name}】加入牌組。`;
  }
  const upgradedSet = new Set(upgradePairs.map(p => p.after));
  const newlyAddedCards = previewCards.filter(c => !upgradedSet.has(c));
  if (upgradePairs.length > 0 && typeof playCardUpgradeAnim === 'function') {
    playCardUpgradeAnim(upgradePairs, '⚒️ 隨機鍛造強化！').then(() => {
      if (newlyAddedCards.length > 0 && typeof spawnCardToDeckFly === 'function') spawnCardToDeckFly(newlyAddedCards);
      showEventResult(msg, previewCards);
    });
    return;
  }
  if (newlyAddedCards.length > 0 && typeof spawnCardToDeckFly === 'function') {
    spawnCardToDeckFly(newlyAddedCards);
  }
  showEventResult(msg, previewCards);
}

let pileModalContext = null;
let customModalContext = null;

function openPileModal(mode) {
  if (!G) return;
  let title = '🃏 目前牌組', list = G.deck, allowUpgrade = true;
  if (mode === 'draw' && G.combat) { title = '📜 抽牌堆'; list = G.combat.drawPile; allowUpgrade = false; }
  if (mode === 'discard' && G.combat) { title = '🗑️ 棄牌堆'; list = G.combat.discardPile; allowUpgrade = false; }
  if (mode === 'exhaust' && G.combat) { title = '🔥 消耗牌堆'; list = G.combat.exhaustPile; allowUpgrade = false; }
  openPileViewModal(title, list, allowUpgrade);
}

function openPileViewModal(title, cards, allowUpgrade = true) {
  customModalContext = null;
  pileModalContext = { title, cards, allowUpgrade };
  const chk = document.getElementById('chk-show-upgrade');
  chk.checked = false;
  renderPileViewModal();
  document.getElementById('card-modal').classList.add('open');
}

function onToggleUpgradePreview() {
  if (pileModalContext && pileModalContext.allowUpgrade) renderPileViewModal();
  else if (customModalContext && customModalContext.showFooter) renderCustomCardModal();
}

function renderPileViewModal() {
  const { title, cards, allowUpgrade } = pileModalContext;
  const showUpgrade = !!allowUpgrade && document.getElementById('chk-show-upgrade').checked;
  modalMandatory = false;
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-close-btn').style.display = 'inline-block';
  document.getElementById('modal-forge-preview').style.display = 'none';
  document.getElementById('modal-footer').classList.toggle('show', !!allowUpgrade);

  const wrap = document.getElementById('modal-cards');
  wrap.style.display = 'flex';
  wrap.innerHTML = '';

  if (cards.length === 0) {
    wrap.innerHTML = '<p style="color:#94a3b8;">目前沒有卡牌</p>';
    return;
  }

  cards.forEach(c => {
    if (showUpgrade) {
      if (c.type === 'status' || c.type === 'curse') {
        wrap.appendChild(buildCardElement(c, null, true));
      } else if (c.upgraded) {
        const box = document.createElement('div');
        box.className = 'upgrade-pair-box';
        box.style.flexDirection = 'column';
        box.appendChild(buildCardElement(c, null, true));
        const tag = document.createElement('div');
        tag.className = 'already-up-tag';
        tag.textContent = '已升級 ✓';
        box.appendChild(tag);
        wrap.appendChild(box);
      } else {
        const box = document.createElement('div');
        box.className = 'upgrade-pair-box';
        box.appendChild(buildCardElement(c, null, true));
        const arr = document.createElement('div');
        arr.className = 'upgrade-pair-arrow';
        arr.textContent = '➔';
        box.appendChild(arr);
        box.appendChild(buildCardElement(makeUpgradedPreview(c), null, true));
        wrap.appendChild(box);
      }
    } else {
      const clickHandler = (allowUpgrade && c.type !== 'status' && c.type !== 'curse') ? () => openSingleCardInspect(c) : null;
      wrap.appendChild(buildCardElement(c, clickHandler, true));
    }
  });
}

function openSingleCardInspect(card) {
  const stage = document.getElementById('modal-forge-preview');
  document.getElementById('modal-cards').style.display = 'none';
  document.getElementById('modal-footer').classList.remove('show');
  stage.style.display = 'block';

  if (card.upgraded) {
    document.getElementById('modal-title').textContent = `🔍 卡牌檢視：${card.name}`;
    stage.innerHTML = `
      <div class="upgrade-compare-stage">
        <div class="upgrade-diff-badge">此卡牌已達最高升級狀態 ✓</div>
        <div id="insp-slot-single"></div>
        <button class="action-btn primary" onclick="renderPileViewModal()">↩️ 返回牌組列表</button>
      </div>`;
    document.getElementById('insp-slot-single').appendChild(buildCardElement(card, null, true));
    return;
  }

  const after = makeUpgradedPreview(card);
  const diffTxt = describeUpgradeDiff(card, after);
  document.getElementById('modal-title').textContent = `🔍 卡牌升級前後預覽：${card.name}`;
  stage.innerHTML = `
    <div class="upgrade-compare-stage">
      <div class="upgrade-diff-badge">✨ 升級變化：${diffTxt}</div>
      <div class="upgrade-compare-cards">
        <div>
          <div class="upgrade-slot-label">升級前</div>
          <div id="insp-slot-before"></div>
        </div>
        <div class="upgrade-arrow">➔</div>
        <div>
          <div class="upgrade-slot-label after">升級後 (+)</div>
          <div id="insp-slot-after"></div>
        </div>
      </div>
      <button class="action-btn primary" onclick="renderPileViewModal()">↩️ 返回牌組列表</button>
    </div>`;
  document.getElementById('insp-slot-before').appendChild(buildCardElement(card, null, true));
  document.getElementById('insp-slot-after').appendChild(buildCardElement(after, null, true));
}

function openRemoveCardModal(onDone, mandatory) {
  const removable = G.deck.filter(c => !c.eternal);
  if (removable.length === 0) {
    if (onDone) onDone();
    return;
  }
  const hasEternal = G.deck.some(c => c.eternal);
  const title = hasEternal ? '🗑️ 點選要移除的 1 張牌（永恆牌無法移除）' : '🗑️ 點選要移除的 1 張牌';
  openCustomCardModal(title, removable, c => {
    if (c.eternal) return;
    const idx = G.deck.indexOf(c);
    if (idx >= 0) G.deck.splice(idx, 1);
    closeCardModal();
    if (onDone) onDone();
  }, mandatory, false);
}

function openCustomCardModal(title, cards, onClickCard, mandatory, showFooter = false) {
  pileModalContext = null;
  customModalContext = { title, cards, onClickCard, mandatory: !!mandatory, showFooter: !!showFooter };
  const chk = document.getElementById('chk-show-upgrade');
  if (chk) chk.checked = false;
  renderCustomCardModal();
  document.getElementById('card-modal').classList.add('open');
}

function renderCustomCardModal() {
  if (!customModalContext) return;
  const { title, cards, onClickCard, mandatory, showFooter } = customModalContext;
  const showUp = !!showFooter && !!document.getElementById('chk-show-upgrade')?.checked;
  modalMandatory = !!mandatory;
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-close-btn').style.display = mandatory ? 'none' : 'inline-block';
  document.getElementById('modal-forge-preview').style.display = 'none';
  document.getElementById('modal-footer').classList.toggle('show', !!showFooter);
  const wrap = document.getElementById('modal-cards');
  wrap.style.display = 'flex';
  wrap.innerHTML = '';
  if (cards.length === 0) {
    wrap.innerHTML = '<p style="color:#94a3b8;">目前沒有卡牌</p>';
  } else {
    cards.forEach(c => {
      if (showUp && c.type !== 'status' && c.type !== 'curse' && !c.upgraded) {
        const holder = document.createElement('div');
        holder.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:8px;';
        const pair = document.createElement('div');
        pair.className = 'upgrade-pair-box';
        pair.style.cursor = onClickCard ? 'pointer' : 'default';
        pair.appendChild(buildCardElement(c, null, true));
        const arr = document.createElement('div');
        arr.className = 'upgrade-pair-arrow';
        arr.textContent = '➔';
        pair.appendChild(arr);
        pair.appendChild(buildCardElement(makeUpgradedPreview(c), null, true));
        if (onClickCard) pair.onclick = () => onClickCard(c);
        holder.appendChild(pair);
        if (onClickCard) {
          const pickBtn = document.createElement('button');
          pickBtn.className = 'action-btn primary';
          pickBtn.style.cssText = 'padding:6px 18px;font-size:0.86rem;';
          pickBtn.textContent = `選擇【${c.name}】`;
          pickBtn.onclick = () => onClickCard(c);
          holder.appendChild(pickBtn);
        }
        wrap.appendChild(holder);
      } else {
        wrap.appendChild(buildCardElement(c, onClickCard ? () => onClickCard(c) : null, true));
      }
    });
  }
}

function closeCardModal() {
  if (resolveCombatCardChoice) {
    const resolve = resolveCombatCardChoice;
    resolveCombatCardChoice = null;
    resolve(null);
  }
  modalMandatory = false;
  pileModalContext = null;
  customModalContext = null;
  document.getElementById('modal-forge-preview').style.display = 'none';
  document.getElementById('modal-cards').style.display = 'flex';
  document.getElementById('modal-footer').classList.remove('show');
  document.getElementById('card-modal').classList.remove('open');
}

function calcRunScore(victory, elapsedSec, towerKnockdown = false) {
  const totalFloors = (G.act === 3) ? (G.hero.mapFloors + 4 + G.floor)
    : (G.act === 2) ? (G.hero.mapFloors + G.floor) : G.floor;
  const floorPts = totalFloors * 20;
  const battlePts = (G.battlesWon || 0) * 25;
  const elitePts = (G.elitesDefeated || 0) * 60;
  const bossPts = (G.bossesDefeated || 0) * 120;
  const relicPts = (G.relics ? G.relics.length : 0) * 25;
  const upgCount = G.deck ? G.deck.filter(c => c.upgraded).length : 0;
  const forgePts = upgCount * 15;
  const goldPts = Math.floor((G.gold || 0) * 0.5);
  const hpPts = victory ? (G.hp * 3) : 0;
  const clearPts = victory ? (G.act === 3 ? 1000 : ((G.act === 2 && !towerKnockdown) ? 550 : 200)) : 0;
  const speedPts = (victory && elapsedSec > 0 && elapsedSec < 900) ? Math.max(0, Math.round((900 - elapsedSec) / 9)) : 0;
  const baseScore = floorPts + battlePts + elitePts + bossPts + relicPts + forgePts + goldPts + hpPts + clearPts + speedPts;
  const ascMult = G.endingMode ? 3.00 : (G.dreadMode ? 2.30 : (1 + (G.ascension || 0) * 0.15));
  const finalScore = Math.round(baseScore * ascMult);
  // 將本場戰績與分數編碼為實質雜湊密文（末段 8 位十六進位封裝本場最終分數）
  const scoreHex = finalScore.toString(16).toUpperCase().padStart(8, '0');
  const seed = ((finalScore * 2654435761) ^ ((G.battlesWon || 0) * 1597334677) ^ (elapsedSec * 2246822519) ^ ((G.deck ? G.deck.length : 10) * 374761393)) >>> 0;
  const rng = createSeededRng(seed || 1);
  const ch = '0123456789ABCDEF';
  const prefixLen = (G.hero.id === 'AES' ? 24 : 8);
  let prefix = '';
  for (let i = 0; i < prefixLen; i++) prefix += ch[Math.floor(rng() * 16)];
  const cipherHex = `0x${prefix}${scoreHex}`;
  const parts = [
    `層數 +${floorPts}`,
    `戰績 +${battlePts + elitePts + bossPts}`,
    `收藏鍛造 +${relicPts + forgePts + goldPts}`
  ];
  if (victory) parts.push(`登頂狀態 +${clearPts + hpPts + speedPts}`);
  return { finalScore, baseScore, ascMult, cipherHex, parts };
}

function showEnding(victory, towerKnockdown = false, unlockedDread = false, unlockedEnding = false) {
  if (G?.tutorial) { finishTutorial(victory); return; }
  if (!G || G.runRecorded) return;
  G.runRecorded = true;
  if (timerHandle) clearInterval(timerHandle);
  const elapsedSec = Math.floor((Date.now() - G.startTime) / 1000) + (G.savedElapsedSec || 0);
  const scoreInfo = calcRunScore(victory, elapsedSec, towerKnockdown);
  const isNewBest = recordRunStats(victory, elapsedSec, scoreInfo.finalScore);
  const unlockedAsc = victory ? unlockAscensionForHero(G.hero.id) : 0;
  clearSaveData();
  const elapsed = document.getElementById('tb-timer').textContent;
  const ascLabel = G.endingMode ? ' · 🌌 結局模式' : (G.dreadMode ? ' · 👁️ 恐懼模式' : (G.ascension > 0 ? ` · 進階 Lv.${G.ascension}` : ''));
  document.getElementById('end-title').textContent = towerKnockdown
    ? `登頂成功 · ${G.hero.name}${ascLabel}`
    : victory
    ? (G.act === 2
      ? (G.dreadMode
        ? `👁️ 恐懼征服者！${G.hero.name} 突破恐懼模式終焉試煉！`
        : `🏆 最終試煉征服者！${G.hero.name} 制霸進階 Lv.${G.ascension}！`)
      : `🏆 登頂成功！${G.hero.name}${ascLabel} 完成所有 ${G.hero.totalRounds} Rounds！`)
    : `💀 挑戰失敗${ascLabel}`;
  const subEl = document.getElementById('end-sub');
  if (victory) {
    const baseTxt = `${towerKnockdown ? '你被終焉「CodeName:Lee」擊倒。<br>' : ''}總耗時 ${elapsed} ｜ 勝場 ${G.battlesWon} ｜ 收集遺物 ${G.relics.length} 件 ｜ 牌組 ${G.deck.length} 張`;
    let badges = '';
    if (unlockedAsc > 0) {
      badges += `<br><span style="display:inline-block;margin-top:8px;padding:4px 14px;border-radius:999px;background:rgba(153,27,27,0.55);border:1.5px solid #f87171;color:#fde68a;font-weight:900;">🔥 已為【${G.hero.name}】解鎖進階模式 Lv.${unlockedAsc}！</span>`;
    }
    if (unlockedDread) {
      badges += `<br><span style="display:inline-block;margin-top:8px;padding:4px 14px;border-radius:999px;background:rgba(88,28,135,0.72);border:1.5px solid #e879f9;color:#fae8ff;font-weight:900;">👁️ 已為【${G.hero.name}】解鎖【恐懼模式】！</span>`;
    }
    if (unlockedEnding) {
      badges += `<br><span style="display:inline-block;margin-top:8px;padding:4px 14px;border-radius:999px;background:linear-gradient(90deg,rgba(76,5,25,0.88),rgba(30,27,75,0.88));border:1.5px solid #ff2a6d;color:#ffe4ec;font-weight:900;box-shadow:0 0 14px rgba(255,42,109,0.5);">🌌 已為【${G.hero.name}】解鎖最高難度【結局】！</span>`;
    }
    subEl.innerHTML = baseTxt + badges;
  } else {
    const actPrefix = G.act === 3 ? '終幕 ' : (G.act === 2 ? '終焉 ' : '');
    subEl.textContent = `止步於${actPrefix}第 ${G.floor} 層 ｜ 耗時 ${elapsed}`;
  }
  const multTxt = G.endingMode
    ? ` × 結局 (${scoreInfo.ascMult.toFixed(2)}×)`
    : G.dreadMode
    ? ` × 恐懼 (${scoreInfo.ascMult.toFixed(2)}×)`
    : (G.ascension > 0 ? ` × A${G.ascension} (${scoreInfo.ascMult.toFixed(2)}×)` : '');
  const bestBadge = isNewBest
    ? `<span style="display:inline-block;margin-left:8px;padding:2px 9px;border-radius:999px;background:rgba(234,179,8,0.22);border:1px solid #facc15;color:#fde047;font-size:0.78rem;vertical-align:middle;">✨ 歷史新高</span>`
    : '';
  document.getElementById('end-cipher').innerHTML = `
    <div style="font-family:'Microsoft JhengHei',sans-serif;font-size:1.38rem;font-weight:900;color:#fde047;margin-bottom:6px;">
      🏅 最終分數：${scoreInfo.finalScore.toLocaleString()} 分${bestBadge}
    </div>
    <div style="font-family:'Microsoft JhengHei',sans-serif;font-size:0.82rem;color:#cbd5e1;line-height:1.5;margin-bottom:8px;">
      ${scoreInfo.parts.join(' ｜ ')}${multTxt}
    </div>
    <div style="font-size:0.76rem;color:${victory ? '#38bdf8' : '#f87171'};opacity:0.9;">
      ${victory ? `CIPHERTEXT: ${scoreInfo.cipherHex}` : `ENCRYPTION BROKEN · DIGEST: ${scoreInfo.cipherHex}`}
    </div>
  `;
  document.querySelectorAll('#scr-end button').forEach(b => { b.disabled = false; b.style.visibility = ''; });
  showScreen('scr-end');
}

function forceExitEndingGame() {
  // 1. Android APK 原生橋接：直接結束 Activity 並終止程序（強制退出遊戲）
  try {
    if (window.CryptoSpireNative && typeof window.CryptoSpireNative.forceExit === 'function') {
      window.CryptoSpireNative.forceExit();
      return;
    }
  } catch (e) {}
  // 2. 桌面封裝（WebView2 / Electron / Cordova）或瀏覽器分頁關閉
  try { if (navigator.app && typeof navigator.app.exitApp === 'function') navigator.app.exitApp(); } catch (e) {}
  try { window.open('', '_self'); } catch (e) {}
  try { window.close(); } catch (e) {}
  // 3. 若在一般瀏覽器因安全性政策無法自動關閉視窗，立即跳離至空白頁強制終止遊戲執行
  setTimeout(() => {
    try { window.location.replace('about:blank'); } catch (e) {}
    try { document.documentElement.innerHTML = ''; } catch (e) {}
  }, 240);
}

async function showPrimordialWangEnding() {
  if (!G || G.runRecorded) return;
  const token = ++actionToken;
  G.runRecorded = true;
  if (timerHandle) clearInterval(timerHandle);

  // 先完整寫入遊玩紀錄並清除進行中存檔，確保後續崩潰絕對保留所有戰績！
  const elapsedSec = Math.floor((Date.now() - G.startTime) / 1000) + (G.savedElapsedSec || 0);
  const scoreInfo = calcRunScore(true, elapsedSec, false);
  const isNewBest = recordRunStats(true, elapsedSec, scoreInfo.finalScore);
  unlockAscensionForHero(G.hero.id);
  unlockDreadForHero(G.hero.id);
  unlockEndingForHero(G.hero.id);
  clearSaveData();

  const elapsed = document.getElementById('tb-timer').textContent;
  document.getElementById('end-title').textContent = '原初之王：王條悟';
  document.getElementById('end-sub').innerHTML = `
    <div style="font-size:1.18rem;font-weight:900;color:#ffe4ec;text-shadow:0 0 14px #ff2a6d,2px 0 0 rgba(0,240,255,0.65);margin:8px 0 14px;line-height:1.65;">
      「現在你已經成為這世界的王了，離開吧，這裡甚麼也不剩了」
    </div>
    <div style="font-size:0.86rem;color:#cbd5e1;">
      總耗時 ${elapsed} ｜ 勝場 ${G.battlesWon} ｜ 收集遺物 ${G.relics.length} 件 ｜ 牌組 ${G.deck.length} 張
    </div>`;
  const bestBadge = isNewBest
    ? `<span style="display:inline-block;margin-left:8px;padding:2px 9px;border-radius:999px;background:rgba(234,179,8,0.22);border:1px solid #facc15;color:#fde047;font-size:0.78rem;vertical-align:middle;">✨ 歷史新高</span>`
    : '';
  document.getElementById('end-cipher').innerHTML = `
    <div style="font-family:'Microsoft JhengHei',sans-serif;font-size:1.38rem;font-weight:900;color:#fde047;margin-bottom:6px;">
      🏅 最終分數：${scoreInfo.finalScore.toLocaleString()} 分${bestBadge}
    </div>
    <div style="font-family:'Microsoft JhengHei',sans-serif;font-size:0.82rem;color:#cbd5e1;line-height:1.5;margin-bottom:8px;">
      ${scoreInfo.parts.join(' ｜ ')} × 結局 (${scoreInfo.ascMult.toFixed(2)}×)
    </div>
    <div style="font-size:0.76rem;color:#ff85a2;opacity:0.92;">
      WORLD_SEED_CONSUMED · DIGEST: ${scoreInfo.cipherHex}
    </div>`;
  // 結算期間鎖定按鈕，讓 5 秒雜訊覆蓋與崩潰完整呈現
  document.querySelectorAll('#scr-end button').forEach(b => { b.disabled = true; b.style.visibility = 'hidden'; });
  showScreen('scr-end');

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const noiseCanvas = document.createElement('canvas');
  noiseCanvas.className = 'wang-noise-canvas';
  document.body.appendChild(noiseCanvas);
  await animateWangStaticRamp(noiseCanvas, 0, 1, reduced ? 2000 : 5000, token);

  // 切斷音樂並輸出短促爆音雜訊（安全包覆）
  try { pauseOtherBgmTracks(null); } catch (e) {}
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      const actx = new AudioCtx();
      const buf = actx.createBuffer(1, actx.sampleRate * 0.22, actx.sampleRate);
      const chData = buf.getChannelData(0);
      for (let i = 0; i < chData.length; i++) chData[i] = (Math.random() * 2 - 1) * 0.18;
      const src = actx.createBufferSource();
      src.buffer = buf;
      src.connect(actx.destination);
      src.start();
    }
  } catch (e) {}

  // 故意使遊戲顯示致命錯誤 CG 後強制退出（所有遊玩紀錄已於前面安全寫入 localStorage，重新開啟遊戲即可檢視）
  document.body.innerHTML = `
    <div class="wang-crash-screen" id="wang-crash-screen" role="alert">
      <div class="wang-crash-code">FATAL EXCEPTION: 0x00000666 [WORLD_INSTANCE_TERMINATED]</div>
      <div class="wang-crash-dump">Process: com.cryptospire.next (PID 666)
Signal: SIGSEGV (SEGV_MAPERR) at 0x0000000000000666
Cause: Primordial Sovereign memory space collapsed — nothing remains.
Archive: Play record &amp; clear score flushed safely to local storage.
Status: Force terminating application...</div>
      <div class="wang-crash-whisper">「現在你已經成為這世界的王了，離開吧，這裡甚麼也不剩了」</div>
    </div>`;
  await sleep(reduced ? 1200 : 2200);
  const crashEl = document.getElementById('wang-crash-screen');
  if (crashEl) crashEl.classList.add('exiting');
  await sleep(240);
  setTimeout(() => {
    try { forceExitEndingGame(); } catch (e) {}
    throw new Error('FATAL EXCEPTION 0x00000666: CRYPTO_SPIRE_WORLD_TERMINATED (Run record preserved)');
  }, 40);
}

// 防止平板 / 手機雙擊放大，並提供全螢幕模式＋精準可視高度同步
let fsBannerDismissed = false;

function isFullscreenActive() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement || window.navigator.standalone);
}

function showFsToast(msg) {
  const t = document.getElementById('fs-toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._tm);
  t._tm = setTimeout(() => t.classList.remove('show'), 3600);
}

function dismissFsBanner() {
  fsBannerDismissed = true;
  const b = document.getElementById('fs-mobile-banner');
  if (b) b.classList.remove('show');
}

function isNativeApkEnv() {
  return /CryptoSpireAPK/i.test(navigator.userAgent || '')
    || (location.protocol === 'file:' && /Android/i.test(navigator.userAgent || ''))
    || !!window.__CRYPTO_SPIRE_APK__;
}

function updateFullscreenUI() {
  const fl = document.getElementById('btn-fs-float');
  const tb = document.getElementById('tb-fs-btn');
  const st = document.getElementById('btn-set-fs');
  const bn = document.getElementById('fs-mobile-banner');
  const nativeApk = isNativeApkEnv();
  const ua = navigator.userAgent || '';
  const isMobileLowPower = nativeApk || /Android|iPhone|iPad|iPod|Mobile/i.test(ua)
    || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 920);
  document.documentElement.classList.toggle('android-low-power', isMobileLowPower);
  if (nativeApk) {
    document.documentElement.classList.add('is-native-apk');
    if (fl) fl.classList.add('hide');
    if (bn) bn.classList.remove('show');
    return;
  }
  const fs = isFullscreenActive();
  const topbarVisible = document.getElementById('sts-topbar')?.classList.contains('show');
  if (fl) {
    fl.classList.toggle('hide', !!topbarVisible);
    fl.textContent = fs ? '🗗 退出全螢幕' : '⛶ 全螢幕';
  }
  if (tb) tb.textContent = fs ? '🗗' : '⛶';
  if (st) st.textContent = fs ? '🗗 退出全螢幕模式' : '⛶ 進入全螢幕模式';
  if (bn) {
    const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const vw = window.visualViewport ? window.visualViewport.width : window.innerWidth;
    const isShortLandscape = (vw > vh && vh < 480);
    bn.classList.toggle('show', !G?.tutorial && currentScreenId !== 'scr-tower-epilogue' && !fs && !fsBannerDismissed && isShortLandscape);
  }
}

async function toggleFullscreen() {
  try {
    if (isFullscreenActive()) {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } else {
      const el = document.documentElement;
      if (el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: 'hide' }).catch(() => el.requestFullscreen());
      } else if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      } else {
        showFsToast('此瀏覽器不支援網頁全螢幕；iOS Safari 請點分享鍵 →「加入主畫面」即可全螢幕遊玩！');
        return;
      }
      if (screen.orientation && screen.orientation.lock) {
        screen.orientation.lock('landscape').catch(() => {});
      }
    }
  } catch (err) {
    showFsToast('無法切換全螢幕；可將網頁「加入主畫面」以獲得完整全螢幕體驗。');
  }
  setTimeout(() => { syncAppViewportHeight(); updateFullscreenUI(); }, 120);
}

function syncAppViewportHeight() {
  const h = Math.round(window.visualViewport ? window.visualViewport.height : window.innerHeight);
  if (h > 120) document.documentElement.style.setProperty('--app-h', h + 'px');
  updateFullscreenUI();
  if (G && G.combat) layoutHandFan();
  if (activeDrag) layoutCardDropZone(activeDrag);
  if (typeof fitShopCarpet === 'function') fitShopCarpet();
  document.querySelectorAll('.sts-card:not(.card-unseen)').forEach(queueCardTextFit);
}

function installTouchZoomGuard() {
  document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false });
  document.addEventListener('gesturechange', e => e.preventDefault(), { passive: false });
  document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
  let lastTouchEnd = 0;
  document.addEventListener('touchend', e => {
    const now = Date.now();
    if (now - lastTouchEnd <= 320) {
      if (!e.target.closest('input, textarea, select')) e.preventDefault();
    }
    lastTouchEnd = now;
  }, { passive: false });
  window.addEventListener('resize', syncAppViewportHeight);
  window.addEventListener('orientationchange', () => setTimeout(syncAppViewportHeight, 160));
  document.addEventListener('fullscreenchange', () => setTimeout(syncAppViewportHeight, 100));
  document.addEventListener('webkitfullscreenchange', () => setTimeout(syncAppViewportHeight, 100));
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncAppViewportHeight);
  }
  syncAppViewportHeight();
}

installTouchZoomGuard();
document.fonts?.ready.then(() => document.querySelectorAll('.sts-card:not(.card-unseen)').forEach(queueCardTextFit));
injectDungeonBackdrops();
initHomeScreen();
initSelectScreen();
updateFullscreenUI();
initBgmSystem();
)JS";
}

int main() {
    const std::string outputPath = "crypto_spire.html";
    std::ofstream out(outputPath, std::ios::binary);
    if (!out) {
        std::cerr << "Error: 無法建立輸出檔案 " << outputPath << std::endl;
        return 1;
    }

    out << "<!DOCTYPE html>\n"
        << "<html lang=\"zh-Hant\">\n"
        << "<head>\n"
        << "<meta charset=\"UTF-8\">\n"
        << "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover\">\n"
        << "<meta name=\"mobile-web-app-capable\" content=\"yes\">\n"
        << "<meta name=\"apple-mobile-web-app-capable\" content=\"yes\">\n"
        << "<meta name=\"apple-mobile-web-app-status-bar-style\" content=\"black-translucent\">\n"
        << "<meta name=\"theme-color\" content=\"#0a0d14\">\n"
        << "<title>Crypto Spire · 密碼學尖塔 v1.4.0 beta</title>\n"
        << "<style>\n";
    writeCSS(out);
    out << "</style>\n"
        << "</head>\n"
        << "<body>\n";
    writeHTMLBody(out);
    out << "<script>\n"
        << serializeGameData()
        << "\n";
    writeSVGArtJS(out);
    out << "\n";
    writeEngineJS(out);
    out << "</script>\n"
        << "</body>\n"
        << "</html>\n";
    out.close();

    std::cout << "[OK] 成功產出網頁小遊戲：" << outputPath << std::endl;
    return 0;
}

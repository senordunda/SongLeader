// Song Leader build 74
/* ==========================================================================
   Song Leader — Stage 4 Complete Application Logic
   - Hymnal Search, Quick Topics (Inv / LS), Favorites, Custom Tags, With Scans
   - "Don't Sing" Flag + Reason, Personal Notes, 901+ Supplement Toggle
   - Worship Songlist Planner, Key Progression Strip, & Sunday Podium Runner Mode
   - Singing History Log & Automatic "Last Sung" Recency Indicators
   - Top-Center Anchored Zoom (50%–250%), Drag Pan, Fullscreen, Treble Pitch Pipe
   - Complete LocalStorage Persistence + One-Tap JSON Backup / Restore
   ========================================================================== */

(() => {
  "use strict";

  const profiles = window.SongLeaderStore;
  const libraryStorage = profiles.storage;
  const STORAGE_KEYS = {
    TRANSPOSITIONS: "pftl_transpositions_v1",
    SHOW_SUPPLEMENT: "pftl_show_supplement_v1",
    FAVORITES: "pftl_favorites_v1",
    CUSTOM_TAGS: "pftl_custom_tags_v1",
    DONT_SING: "pftl_dont_sing_v1",
    NOTES: "pftl_notes_v1",
    SETLISTS: "pftl_setlists_v1",
    HISTORY: "pftl_history_v1",
    DARK_MODE: "pftl_dark_mode_v1",
    BIBLE_VERSION: "pftl_bible_version_v1",
    UI_LANGUAGE: "pftl_ui_language_v1",
    READABILITY: "pftl_readability_v1",
    PRIMARY_HYMNAL: "pftl_primary_hymnal_v1",
    MULTI_BOOK: "pftl_multi_book_v1",
    ENABLED_HYMNALS: "pftl_enabled_hymnals_v1",
    MANUAL_KEYS: "pftl_manual_keys_v1",
    START_NOTES: "pftl_start_notes_v1",
    START_NOTE_DISPLAY: "pftl_start_note_display_v1",
    WAKE_LOCK: "pftl_wake_lock_v1",
    ONBOARDED: "pftl_onboarded_v1",
    WORSHIP_ELEMENTS_ENABLED: "pftl_worship_elements_v1",
    CUSTOM_SONG_ROLES: "pftl_custom_song_roles_v1",
    HIDDEN_DEFAULT_ROLES: "pftl_hidden_default_roles_v1",
    HIDE_SEARCH_FOOTER: "pftl_hide_search_footer_v1",
    HIDE_DONT_SING: "pftl_hide_dont_sing_v1",
    HIDE_TOPIC_FILTERS: "pftl_hide_topic_filters_v1",
    QUICK_BUILD_TEMPLATE: "pftl_quick_build_template_v1",
  };

  const START_NOTE_DEFS = {
    "low-5": { label: "Sol,", numLabel: "5,", majorOffset: -5, minorOffset: -5 },
    "low-6": { label: "La,",  numLabel: "6,", majorOffset: -3, minorOffset: -4 },
    "low-7": { label: "Ti,",  numLabel: "7,", majorOffset: -1, minorOffset: -2 },
    "1":     { label: "Do",   numLabel: "1",  majorOffset: 0,  minorOffset: 0 },
    "2":     { label: "Re",   numLabel: "2",  majorOffset: 2,  minorOffset: 2 },
    "3":     { label: "Mi",   numLabel: "3",  majorOffset: 4,  minorOffset: 3 },
    "4":     { label: "Fa",   numLabel: "4",  majorOffset: 5,  minorOffset: 5 },
    "5":     { label: "Sol",  numLabel: "5",  majorOffset: 7,  minorOffset: 7 },
    "6":     { label: "La",   numLabel: "6",  majorOffset: 9,  minorOffset: 8 },
    "7":     { label: "Ti",   numLabel: "7",  majorOffset: 11, minorOffset: 10 },
    "8":     { label: "Do'",  numLabel: "8",  majorOffset: 12, minorOffset: 12 },
  };

  const BIBLE_BOOK_ORDER = [
    "Genesis","Exodus","Leviticus","Numbers","Deuteronomy","Joshua","Judges","Ruth",
    "1 Samuel","2 Samuel","1 Kings","2 Kings","1 Chronicles","2 Chronicles","Ezra","Nehemiah","Esther",
    "Job","Psalm","Psalms","Proverbs","Ecclesiastes","Song of Solomon",
    "Isaiah","Jeremiah","Lamentations","Ezekiel","Daniel","Hosea","Joel","Amos","Obadiah","Jonah",
    "Micah","Nahum","Habakkuk","Zephaniah","Haggai","Zechariah","Malachi",
    "Matthew","Mark","Luke","John","Acts","Romans","1 Corinthians","2 Corinthians","Galatians",
    "Ephesians","Philippians","Colossians","1 Thessalonians","2 Thessalonians","1 Timothy","2 Timothy",
    "Titus","Philemon","Hebrews","James","1 Peter","2 Peter","1 John","2 John","3 John","Jude","Revelation"
  ];

  const HYMNALS = {
    pftl: { id: "pftl", code: "PFTL", name: "Praise for the Lord", file: "./pftl_hymns.json", hasSupplement: true },
    sfp:  { id: "sfp",  code: "SFP",  name: "Songs of Faith and Praise", file: "./sfp_hymns.json", hasSupplement: false },
    hfw:  { id: "hfw",  code: "HFW",  name: "Hymns for Worship", file: "./hfw_hymns.json", hasSupplement: false },
    ss:   { id: "ss",   code: "SS",   name: "Sacred Selections", file: "./ss_hymns.json", hasSupplement: false },
    phss: { id: "phss", code: "PHSS", name: "Psalms, Hymns, and Spiritual Songs", file: "./phss_hymns.json", hasSupplement: false },
    sotc: { id: "sotc", code: "SOTC", name: "Songs of the Church", file: "./sotc_hymns.json", hasSupplement: false },
    cgsh: { id: "cgsh", code: "CGSH",    name: "Church Gospel Songs and Hymns",       file: "./cgsh_hymns.json", hasSupplement: false },
    sc21: { id: "sc21", code: "SOTC 21", name: "Songs of the Church (21st Century)",  file: "./sc21_hymns.json", hasSupplement: false },
    sfwp: { id: "sfwp", code: "SfWP",    name: "Songs for Worship and Praise",        file: "./sfwp_hymns.json", hasSupplement: false },
  };
  const HYMNAL_ORDER = [
    "cgsh", // Church Gospel Songs and Hymns
    "hfw",  // Hymns for Worship
    "pftl", // Praise for the Lord
    "phss", // Praise, Hymns and Spiritual Songs
    "ss",   // Sacred Selections
    "sfwp", // Songs for Worship and Praise
    "sfp",  // Songs of Faith and Praise
    "sotc", // Songs of the Church
    "sc21", // Songs of the Church (21st Century)
  ];

  const SERVICE_SLOTS = [
    "Opening",
    "Song 2",
    "Song 3",
    "Lord's Supper",
    "Offering",
    "Before Sermon",
    "Invitation",
    "Closing",
    "Baptism",
    "Other",
  ];

  const WORSHIP_ELEMENTS = [
    "Announcements",
    "Prayer",
    "Scripture",
    "Lesson",
    "Lord's Supper",
    "Offering",
    "Other",
  ];

  const MAX_CUSTOM_ROLES = 6;

  const TREBLE_OCTAVE = 4;
  const ZOOM_STOPS = [0.5, 0.65, 0.8, 1.0, 1.15, 1.3, 1.45, 1.6, 1.75, 1.9, 2.05, 2.2, 2.35, 2.5];

  const QUICK_CATEGORIES = {
    invitation: {
      label: "Invitation",
      topics: ["gospel", "invitation"],
    },
    "lords-supper": {
      label: "Lord's Supper",
      topics: ["jesus:death", "lord's supper:remembrance", "lord's supper:observance"],
    },
  };

  const NOTE_TO_SEMITONE = {
    C: 0, "B#": 0,
    "C#": 1, Db: 1, "D♭": 1,
    D: 2,
    "D#": 3, Eb: 3, "E♭": 3,
    E: 4, Fb: 4, "F♭": 4,
    F: 5, "E#": 5,
    "F#": 6, Gb: 6, "G♭": 6,
    G: 7,
    "G#": 8, Ab: 8, "A♭": 8,
    A: 9,
    "A#": 10, Bb: 10, "B♭": 10,
    B: 11, Cb: 11, "C♭": 11,
  };

  const SEMITONE_TO_NAME = [
    "C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"
  ];

  const BIBLE_TRANSLATIONS = {
    // Inline via bible-api.com (public domain, CORS enabled, no API key)
    KJV:  { label: "King James Version",        mode: "inline", apiId: "kjv", versionId: 1 },
    ASV:  { label: "American Standard Version", mode: "inline", apiId: "asv", versionId: 12 },

    // External clean links via Bible.com (YouVersion)
    NKJV: { label: "New King James Version",      mode: "link", versionId: 114 },
    ESV:  { label: "English Standard Version",    mode: "link", versionId: 59 },
    NASB: { label: "New American Standard Bible", mode: "link", versionId: 100 },
  };

  const USFM_BOOKS = {
    genesis: "GEN", gen: "GEN", ge: "GEN",
    exodus: "EXO", exod: "EXO", ex: "EXO",
    leviticus: "LEV", lev: "LEV", le: "LEV",
    numbers: "NUM", num: "NUM", nu: "NUM",
    deuteronomy: "DEU", deut: "DEU", dt: "DEU",
    joshua: "JOS", josh: "JOS",
    judges: "JDG", judg: "JDG", jdg: "JDG",
    ruth: "RUT",
    "1 samuel": "1SA", "1 sam": "1SA", "1sa": "1SA",
    "2 samuel": "2SA", "2 sam": "2SA", "2sa": "2SA",
    "1 kings": "1KI", "1 kgs": "1KI", "1ki": "1KI",
    "2 kings": "2KI", "2 kgs": "2KI", "2ki": "2KI",
    "1 chronicles": "1CH", "1 chron": "1CH", "1 chr": "1CH", "1ch": "1CH",
    "2 chronicles": "2CH", "2 chron": "2CH", "2 chr": "2CH", "2ch": "2CH",
    ezra: "EZR", nehemiah: "NEH", neh: "NEH", esther: "EST", est: "EST", job: "JOB",
    psalms: "PSA", psalm: "PSA", ps: "PSA", psa: "PSA",
    proverbs: "PRO", prov: "PRO", pr: "PRO",
    ecclesiastes: "ECC", eccl: "ECC", ecc: "ECC",
    "song of solomon": "SNG", "song of songs": "SNG", song: "SNG", sos: "SNG",
    isaiah: "ISA", isa: "ISA", jeremiah: "JER", jer: "JER",
    lamentations: "LAM", lam: "LAM", ezekiel: "EZK", ezek: "EZK", eze: "EZK",
    daniel: "DAN", dan: "DAN", hosea: "HOS", hos: "HOS", joel: "JOL",
    amos: "AMO", obadiah: "OBA", obad: "OBA", jonah: "JON", micah: "MIC", mic: "MIC",
    nahum: "NAM", nah: "NAM", habakkuk: "HAB", hab: "HAB",
    zephaniah: "ZEP", zeph: "ZEP", haggai: "HAG", hag: "HAG",
    zechariah: "ZEC", zech: "ZEC", malachi: "MAL", mal: "MAL",
    matthew: "MAT", matt: "MAT", mt: "MAT", mark: "MRK", mk: "MRK",
    luke: "LUK", lk: "LUK", john: "JHN", jn: "JHN", acts: "ACT",
    romans: "ROM", rom: "ROM",
    "1 corinthians": "1CO", "1 cor": "1CO", "1co": "1CO",
    "2 corinthians": "2CO", "2 cor": "2CO", "2co": "2CO",
    galatians: "GAL", gal: "GAL", ephesians: "EPH", eph: "EPH",
    philippians: "PHP", phil: "PHP", php: "PHP", colossians: "COL", col: "COL",
    "1 thessalonians": "1TH", "1 thess": "1TH", "1th": "1TH",
    "2 thessalonians": "2TH", "2 thess": "2TH", "2th": "2TH",
    "1 timothy": "1TI", "1 tim": "1TI", "1ti": "1TI",
    "2 timothy": "2TI", "2 tim": "2TI", "2ti": "2TI",
    titus: "TIT", philemon: "PHM", phlm: "PHM",
    hebrews: "HEB", heb: "HEB", james: "JAS", jas: "JAS",
    "1 peter": "1PE", "1 pet": "1PE", "1pe": "1PE",
    "2 peter": "2PE", "2 pet": "2PE", "2pe": "2PE",
    "1 john": "1JN", "1 jn": "1JN", "1jn": "1JN",
    "2 john": "2JN", "2 jn": "2JN", "2jn": "2JN",
    "3 john": "3JN", "3 jn": "3JN", "3jn": "3JN",
    jude: "JUD", revelation: "REV", rev: "REV",
  };

  const scriptureCache = new Map();
  
  const ONBOARDING_KEY = "songleader_onboarding_seen_v1";
  const guestKeys = [...Object.values(STORAGE_KEYS), ONBOARDING_KEY];
  // Pin the same set of keys used by the sign-in review, even where the
  // current guest has no saved value yet.
  if (!profiles.uid) guestKeys.forEach(key => libraryStorage.getItem(key));

  function openOnboardingModal() {
    const modal = document.getElementById("onboardingModal");
    if (modal) modal.classList.remove("hidden");
  }

  function closeOnboardingModal() {
    const modal = document.getElementById("onboardingModal");
    if (modal) modal.classList.add("hidden");
    try {
      libraryStorage.setItem(ONBOARDING_KEY, "1");
    } catch (_) {}
  }

  function maybeShowOnboarding() {
    try {
      if (libraryStorage.getItem(ONBOARDING_KEY)) return;
    } catch (_) {
      return;
    }
    openOnboardingModal();
  }

  function initOnboardingModal() {
    const modal = document.getElementById("onboardingModal");
    const closeBtn = document.getElementById("onboardingCloseBtn");
    const startBtn = document.getElementById("onboardingStartBtn");
    const guideLink = document.getElementById("onboardingGuideLink");
    if (!modal) return;

    if (closeBtn) closeBtn.addEventListener("click", closeOnboardingModal);
    if (startBtn) startBtn.addEventListener("click", closeOnboardingModal);
    if (guideLink) guideLink.addEventListener("click", closeOnboardingModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeOnboardingModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modal.classList.contains("hidden")) {
        closeOnboardingModal();
      }
    });
  }

  // =========================================================================
  // Web Audio Pitch Pipe Engine (Treble Range, Sustained Hold + 1-3-5-1 Arpeggio)
  // =========================================================================
  class PitchPipe {
    constructor() {
      this.ctx = null;
      this.activeNodes = null;
      this.arpTimers = [];
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume();
      }
      return this.ctx;
    }

    midiToFreq(midi) {
      return 440 * Math.pow(2, (midi - 69) / 12);
    }

    semitoneToMidi(semitone) {
      return (TREBLE_OCTAVE + 1) * 12 + ((semitone % 12) + 12) % 12;
    }

    createVoice(ctx, freq, startTime, peakGain = 0.24) {
      const masterGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1450, startTime);

      const osc1 = ctx.createOscillator();
      osc1.type = "triangle";
      osc1.frequency.setValueAtTime(freq, startTime);

      const osc2 = ctx.createOscillator();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(freq * 2, startTime);

      const osc2Gain = ctx.createGain();
      osc2Gain.gain.setValueAtTime(0.18, startTime);

      masterGain.gain.setValueAtTime(0.0001, startTime);
      masterGain.gain.linearRampToValueAtTime(peakGain, startTime + 0.035);

      osc1.connect(filter);
      osc2.connect(osc2Gain);
      osc2Gain.connect(filter);
      filter.connect(masterGain);
      masterGain.connect(ctx.destination);

      osc1.start(startTime);
      osc2.start(startTime);

      return { osc1, osc2, masterGain };
    }

    startSustained(semitone, octaveOffset = 0) {
      this.stopSustained();
      this.stopArpeggio();

      const ctx = this.ensureContext();
      const now = ctx.currentTime;
      const midi = this.semitoneToMidi(semitone) + octaveOffset * 12;
      const freq = this.midiToFreq(midi);
      this.activeNodes = this.createVoice(ctx, freq, now, 0.26);
    }

    stopSustained() {
      if (!this.activeNodes || !this.ctx) return;
      const { osc1, osc2, masterGain } = this.activeNodes;
      this.activeNodes = null;

      const now = this.ctx.currentTime;
      try {
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(Math.max(masterGain.gain.value, 0.0001), now);
        masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.08);
        osc1.stop(now + 0.09);
        osc2.stop(now + 0.09);
      } catch (_) {}
    }

    stopArpeggio() {
      this.arpTimers.forEach((id) => clearTimeout(id));
      this.arpTimers = [];
    }

    playArpeggio(semitone, isMinor, onFinish) {
      this.stopSustained();
      this.stopArpeggio();

      const ctx = this.ensureContext();
      const baseMidi = this.semitoneToMidi(semitone);
      const intervals = isMinor ? [0, 3, 7, 12] : [0, 4, 7, 12];
      const stepSec = 0.30;
      const now = ctx.currentTime + 0.02;

      intervals.forEach((offset, idx) => {
        const noteStart = now + idx * stepSec;
        const noteDur = idx === intervals.length - 1 ? 0.65 : 0.34;
        const freq = this.midiToFreq(baseMidi + offset);
        const { osc1, osc2, masterGain } = this.createVoice(ctx, freq, noteStart, 0.22);

        masterGain.gain.setValueAtTime(0.22, noteStart + noteDur - 0.08);
        masterGain.gain.linearRampToValueAtTime(0.0001, noteStart + noteDur);
        osc1.stop(noteStart + noteDur + 0.02);
        osc2.stop(noteStart + noteDur + 0.02);
      });

      const totalMs = Math.ceil((intervals.length - 1) * stepSec * 1000 + 680);
      const timerId = setTimeout(() => {
        if (typeof onFinish === "function") onFinish();
      }, totalMs);
      this.arpTimers.push(timerId);
    }

    playStartNote(semitone, offsetSemitones, onFinish) {
      this.stopSustained();
      this.stopArpeggio();

      const ctx = this.ensureContext();
      const baseMidi = this.semitoneToMidi(semitone);
      const now = ctx.currentTime + 0.02;

      // Brief tonic reference (0.36s), then sustained starting melody note (0.85s)
      const tonicDur = 0.36;
      const startNoteBegin = now + 0.40;
      const startNoteDur = 0.85;

      const v1 = this.createVoice(ctx, this.midiToFreq(baseMidi), now, 0.21);
      v1.masterGain.gain.setValueAtTime(0.21, now + tonicDur - 0.06);
      v1.masterGain.gain.linearRampToValueAtTime(0.0001, now + tonicDur);
      v1.osc1.stop(now + tonicDur + 0.02);
      v1.osc2.stop(now + tonicDur + 0.02);

      const v2 = this.createVoice(ctx, this.midiToFreq(baseMidi + offsetSemitones), startNoteBegin, 0.25);
      v2.masterGain.gain.setValueAtTime(0.25, startNoteBegin + startNoteDur - 0.08);
      v2.masterGain.gain.linearRampToValueAtTime(0.0001, startNoteBegin + startNoteDur);
      v2.osc1.stop(startNoteBegin + startNoteDur + 0.02);
      v2.osc2.stop(startNoteBegin + startNoteDur + 0.02);

      const timerId = setTimeout(() => {
        if (typeof onFinish === "function") onFinish();
      }, 1300);
      this.arpTimers.push(timerId);
    }
  }

  // =========================================================================
  // Application State
  // =========================================================================
  const pitchPipe = new PitchPipe();

  // Validate before the first render as well as during cloud reconciliation.
  // Legacy song IDs must have the same representation in editors and backups.
  const storedFields = {
    [STORAGE_KEYS.UI_LANGUAGE]: "uiLanguage",
    [STORAGE_KEYS.ENABLED_HYMNALS]: "enabledHymnals",
    [STORAGE_KEYS.TRANSPOSITIONS]: "transpositions",
    [STORAGE_KEYS.MANUAL_KEYS]: "manualKeys",
    [STORAGE_KEYS.START_NOTES]: "startNotes",
    [STORAGE_KEYS.FAVORITES]: "favorites",
    [STORAGE_KEYS.CUSTOM_TAGS]: "customTags",
    [STORAGE_KEYS.DONT_SING]: "dontSing",
    [STORAGE_KEYS.NOTES]: "notes",
    [STORAGE_KEYS.SETLISTS]: "setlists",
    [STORAGE_KEYS.HISTORY]: "history",
    [STORAGE_KEYS.CUSTOM_SONG_ROLES]: "customSongRoles",
    [STORAGE_KEYS.HIDDEN_DEFAULT_ROLES]: "hiddenDefaultRoles",
    [STORAGE_KEYS.QUICK_BUILD_TEMPLATE]: "quickBuildTemplate",
  };
  const state = {
    bookCache: new Map(), // bookId -> prepared hymn array
    hymns: [],            // active books' hymns
    hymnMap: new Map(),   // all loaded hymns by id (including background-loaded for Setlists/History)
    primaryHymnal: HYMNALS[libraryStorage.getItem(STORAGE_KEYS.PRIMARY_HYMNAL)] ? libraryStorage.getItem(STORAGE_KEYS.PRIMARY_HYMNAL) : "pftl",
    multiBookMode: libraryStorage.getItem(STORAGE_KEYS.MULTI_BOOK) === "true",
    enabledHymnals: loadJSON(STORAGE_KEYS.ENABLED_HYMNALS, ["pftl"]),
    activeBookFilter: "all",
    searchQuery: "",
    lyricsSearch: false,
    topicCategory: "all",
    onlyFavorites: false,
    onlyWithScans: false,
    activeCustomTag: "",
    activeTopicBrowse: "",
    activeBibleBook: "",
    activeRotationFilter: "", // "", "due90", "due60", "never"
    browseTab: "topics",
    showSupplement: libraryStorage.getItem(STORAGE_KEYS.SHOW_SUPPLEMENT) === "true",
    darkMode: libraryStorage.getItem(STORAGE_KEYS.DARK_MODE) === "true",
    keepAwake: libraryStorage.getItem(STORAGE_KEYS.WAKE_LOCK) !== "false",
    wakeLockSentinel: null,
    bibleVersion: normalizeBibleVersion(libraryStorage.getItem(STORAGE_KEYS.BIBLE_VERSION) || "KJV"),
    // Preserve a synced preference even before translated screens ship.
    uiLanguage: loadJSON(STORAGE_KEYS.UI_LANGUAGE, window.SongLeaderPlan.defaults.uiLanguage),
    readability: libraryStorage.getItem(STORAGE_KEYS.READABILITY) === "large" ? "large" : "small",
    startNoteDisplay: libraryStorage.getItem(STORAGE_KEYS.START_NOTE_DISPLAY) === "numbers" ? "numbers" : "solfege",
    activeTab: "hymnal",
    selectedId: null,
    hideSearchFooter: libraryStorage.getItem(STORAGE_KEYS.HIDE_SEARCH_FOOTER) === "true",
    hideDontSing: libraryStorage.getItem(STORAGE_KEYS.HIDE_DONT_SING) === "true",
    hideTopicFilters: libraryStorage.getItem(STORAGE_KEYS.HIDE_TOPIC_FILTERS) === "true",

    // Persisted user data
    transpositions: loadJSON(STORAGE_KEYS.TRANSPOSITIONS, {}),
    manualKeys: loadJSON(STORAGE_KEYS.MANUAL_KEYS, {}),
    startNotes: loadJSON(STORAGE_KEYS.START_NOTES, {}),
    favorites: new Set(loadJSON(STORAGE_KEYS.FAVORITES, [])),
    customTags: loadJSON(STORAGE_KEYS.CUSTOM_TAGS, {}),
    dontSing: loadJSON(STORAGE_KEYS.DONT_SING, {}),
    notes: loadJSON(STORAGE_KEYS.NOTES, {}),
    setlists: loadJSON(STORAGE_KEYS.SETLISTS, []),
    history: loadJSON(STORAGE_KEYS.HISTORY, []),

    // Derived history index: { [hymnId]: string (YYYY-MM-DD latest) }
    lastSungMap: new Map(),

    // Setlist UI state
    activeSetlistId: null,
    setlistSettingsOpen: false,
    editingCustomRoleIndex: -1,
    worshipElementsEnabled: libraryStorage.getItem(STORAGE_KEYS.WORSHIP_ELEMENTS_ENABLED) === "true",
    customSongRoles: loadJSON(STORAGE_KEYS.CUSTOM_SONG_ROLES, []).filter((r) => typeof r === "string" && r.trim()).slice(0, MAX_CUSTOM_ROLES),
    hiddenDefaultRoles: loadJSON(STORAGE_KEYS.HIDDEN_DEFAULT_ROLES, []).filter((r) => typeof r === "string"),
    runner: null, // { setlistId, index }
    pickerMode: "setlist", // setlist, replace, quickbuild, finish, history
    replacingItem: null,
    historyQuery: "",

    quickBuildTemplate: loadJSON(STORAGE_KEYS.QUICK_BUILD_TEMPLATE, [
      "Opening",
      "Lord's Supper",
      "Before Sermon",
      "Invitation",
      "Closing",
    ]),
    qbSlots: [], // [{ slot, hymnId, locked, candidates, candIndex }]
    qbPickingSlotIndex: -1,

    manualKey: "C Major",
    highResLoaded: false,
    cachedHighResUrls: new Set(),
    isPrecaching: false,
    zoomLevel: 1.0,
    fsZoomLevel: 1.0,
    isFullscreen: false,
  };

  // Holds the browser's install prompt until the user taps our Install button.
  // Stays null on iPhone/Firefox, where the browser never offers a prompt.
  let deferredInstallPrompt = null;

  // =========================================================================
  // DOM References
  // =========================================================================
  const el = {
    landingScreen: document.getElementById("landingScreen"),
    landingBookButtons: Array.from(document.querySelectorAll(".landing-book-btn")),
    brandTitle: document.getElementById("brandTitle"),
    searchInput: document.getElementById("searchInput"),
    lyricsSearchBtn: document.getElementById("lyricsSearchBtn"),
    searchAlternativeBtn: document.getElementById("searchAlternativeBtn"),
    bookFilterRow: document.getElementById("bookFilterRow"),
    bookFilterSelect: document.getElementById("bookFilterSelect"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    topicTabs: Array.from(document.querySelectorAll(".filter-tab")),
    favFilterBtn: document.getElementById("favFilterBtn"),
    scansFilterBtn: document.getElementById("scansFilterBtn"),
    browseFiltersBtn: document.getElementById("browseFiltersBtn"),
    activeBrowseBar: document.getElementById("activeBrowseBar"),
    activeBrowseLabel: document.getElementById("activeBrowseLabel"),
    clearBrowseFilterBtn: document.getElementById("clearBrowseFilterBtn"),
    browseModal: document.getElementById("browseModal"),
    closeBrowseModalBtn: document.getElementById("closeBrowseModalBtn"),
    browseTabs: Array.from(document.querySelectorAll(".browse-tab")),
    browseSearchWrap: document.getElementById("browseSearchWrap"),
    browseSearchInput: document.getElementById("browseSearchInput"),
    browseResultsList: document.getElementById("browseResultsList"),
    tagFilterRow: document.getElementById("tagFilterRow"),
    tagFilterSelect: document.getElementById("tagFilterSelect"),
    clearTagFilterBtn: document.getElementById("clearTagFilterBtn"),
    resultsSummary: document.getElementById("resultsSummary"),
    hymnList: document.getElementById("hymnList"),
    emptyState: document.getElementById("emptyState"),
    loadErrorBanner: document.getElementById("loadErrorBanner"),
    listLegalFooter: document.querySelector(".list-legal-footer"),
    hideSearchFooterToggle: document.getElementById("hideSearchFooterToggle"),
    hideSearchFooterBtn: document.getElementById("hideSearchFooterBtn"),
    hideDontSingToggle: document.getElementById("hideDontSingToggle"),
    hideTopicFiltersToggle: document.getElementById("hideTopicFiltersToggle"),

    // Setlists tab
    setlistsHome: document.getElementById("setlistsHome"),
    setlistSettingsBtn: document.getElementById("setlistSettingsBtn"),
    newSetlistBtn: document.getElementById("newSetlistBtn"),
    setlistsList: document.getElementById("setlistsList"),
    setlistsEmpty: document.getElementById("setlistsEmpty"),
    setlistEditor: document.getElementById("setlistEditor"),
    backToSetlistsBtn: document.getElementById("backToSetlistsBtn"),
    copySetlistBtn: document.getElementById("copySetlistBtn"),
    startPodiumBtn: document.getElementById("startPodiumBtn"),
    setlistNameInput: document.getElementById("setlistNameInput"),
    setlistDateInput: document.getElementById("setlistDateInput"),
    setlistNotesInput: document.getElementById("setlistNotesInput"),
    keyProgressionBar: document.getElementById("keyProgressionBar"),
    keyProgressionItems: document.getElementById("keyProgressionItems"),
    setlistSongsList: document.getElementById("setlistSongsList"),
    setlistSongsEmpty: document.getElementById("setlistSongsEmpty"),
    setlistFooterActions: document.getElementById("setlistFooterActions"),
    addSongToSetlistBtn: document.getElementById("addSongToSetlistBtn"),
    addElementToSetlistBtn: document.getElementById("addElementToSetlistBtn"),
    precacheHighResBtn: document.getElementById("precacheHighResBtn"),
    offlineReport: document.getElementById("offlineReport"),
    offlineSummary: document.getElementById("offlineSummary"),
    offlineSongs: document.getElementById("offlineSongs"),
    offlineAdvice: document.getElementById("offlineAdvice"),
    logSetlistSungBtn: document.getElementById("logSetlistSungBtn"),
    setlistStatusMsg: document.getElementById("setlistStatusMsg"),
    deleteSetlistBtn: document.getElementById("deleteSetlistBtn"),
    setlistSettings: document.getElementById("setlistSettings"),
    backFromSetlistSettingsBtn: document.getElementById("backFromSetlistSettingsBtn"),
    enableWorshipElementsToggle: document.getElementById("enableWorshipElementsToggle"),
    customRolesCount: document.getElementById("customRolesCount"),
    addCustomRoleForm: document.getElementById("addCustomRoleForm"),
    newCustomRoleInput: document.getElementById("newCustomRoleInput"),
    addCustomRoleBtn: document.getElementById("addCustomRoleBtn"),
    customRoleError: document.getElementById("customRoleError"),
    customRolesList: document.getElementById("customRolesList"),
    defaultRolesToggleList: document.getElementById("defaultRolesToggleList"),

    openQuickBuildBtn: document.getElementById("openQuickBuildBtn"),
    quickBuildModal: document.getElementById("quickBuildModal"),
    closeQuickBuildBtn: document.getElementById("closeQuickBuildBtn"),
    qbServiceName: document.getElementById("qbServiceName"),
    qbServiceDate: document.getElementById("qbServiceDate"),
    qbTopicSelect: document.getElementById("qbTopicSelect"),
    qbKeywordsInput: document.getElementById("qbKeywordsInput"),
    qbFavOnlyToggle: document.getElementById("qbFavOnlyToggle"),
    qbSaveTemplateBtn: document.getElementById("qbSaveTemplateBtn"),
    qbAddSlotBtn: document.getElementById("qbAddSlotBtn"),
    qbSlotsList: document.getElementById("qbSlotsList"),
    qbStatusMsg: document.getElementById("qbStatusMsg"),
    qbGenerateBtn: document.getElementById("qbGenerateBtn"),
    qbCreateSetlistBtn: document.getElementById("qbCreateSetlistBtn"),

    // History tab
    logSongHistoryBtn: document.getElementById("logSongHistoryBtn"),
    historySearchInput: document.getElementById("historySearchInput"),
    historySummary: document.getElementById("historySummary"),
    historyList: document.getElementById("historyList"),
    historyEmpty: document.getElementById("historyEmpty"),

    // Settings & Backup
    primaryHymnalRow: document.getElementById("primaryHymnalRow"),
    primaryHymnalSelect: document.getElementById("primaryHymnalSelect"),
    multiBookToggle: document.getElementById("multiBookToggle"),
    multiBookList: document.getElementById("multiBookList"),
    multiBookCheckboxes: Array.from(document.querySelectorAll(".multibook-cb")),
    darkModeToggle: document.getElementById("darkModeToggle"),
    wakeLockToggle: document.getElementById("wakeLockToggle"),
    readabilitySelect: document.getElementById("readabilitySelect"),
    startNoteDisplaySelect: document.getElementById("startNoteDisplaySelect"),
    bibleVersionSelect: document.getElementById("bibleVersionSelect"),
    showSupplementRow: document.getElementById("showSupplementRow"),
    showSupplementToggle: document.getElementById("showSupplementToggle"),
    statFavCount: document.getElementById("statFavCount"),
    statTagCount: document.getElementById("statTagCount"),
    statDontSingCount: document.getElementById("statDontSingCount"),
    statSetlistsCount: document.getElementById("statSetlistsCount"),
    statHistoryCount: document.getElementById("statHistoryCount"),
    statNotesCount: document.getElementById("statNotesCount"),
    exportBackupBtn: document.getElementById("exportBackupBtn"),
    importBackupInput: document.getElementById("importBackupInput"),
    
    importFavText: document.getElementById("importFavText"),
    importFavTextBtn: document.getElementById("importFavTextBtn"),
    importFavCsvInput: document.getElementById("importFavCsvInput"),
    importFavStatus: document.getElementById("importFavStatus"),
    backupStatusMsg: document.getElementById("backupStatusMsg"),
    clearDataBtn: document.getElementById("clearDataBtn"),

    installAppBtn: document.getElementById("installAppBtn"),
    installAppStatus: document.getElementById("installAppStatus"),

    navItems: Array.from(document.querySelectorAll(".nav-item")),
    tabPanes: {
      hymnal: document.getElementById("view-hymnal"),
      setlists: document.getElementById("view-setlists"),
      history: document.getElementById("view-history"),
      settings: document.getElementById("view-settings"),
    },

    // Detail pane
    songDetailPane: document.getElementById("songDetailPane"),
    detailEmpty: document.getElementById("detailEmpty"),
    detailContent: document.getElementById("detailContent"),
    detailHeader: document.getElementById("detailHeader"),
    pitchBar: document.getElementById("pitchBar"),
    detailScroll: document.getElementById("detailScroll"),
    elementRunnerView: document.getElementById("elementRunnerView"),
    elementRunnerTitle: document.getElementById("elementRunnerTitle"),
    elementRunnerCue: document.getElementById("elementRunnerCue"),
    elementRunnerUpNext: document.getElementById("elementRunnerUpNext"),
    backToListBtn: document.getElementById("backToListBtn"),
    prevHymnBtn: document.getElementById("prevHymnBtn"),
    nextHymnBtn: document.getElementById("nextHymnBtn"),
    detailBookBadge: document.getElementById("detailBookBadge"),
    detailNumber: document.getElementById("detailNumber"),
    detailKeyBadge: document.getElementById("detailKeyBadge"),
    detailFavBtn: document.getElementById("detailFavBtn"),
    detailHymnaryLink: document.getElementById("detailHymnaryLink"),

    setlistRunnerBar: document.getElementById("setlistRunnerBar"),
    runnerPrevBtn: document.getElementById("runnerPrevBtn"),
    runnerSlotLabel: document.getElementById("runnerSlotLabel"),
    runnerPosLabel: document.getElementById("runnerPosLabel"),
    runnerNextBtn: document.getElementById("runnerNextBtn"),
    runnerSong: document.getElementById("runnerSong"),
    runnerTitle: document.getElementById("runnerTitle"),
    runnerCue: document.getElementById("runnerCue"),
    runnerUpNext: document.getElementById("runnerUpNext"),
    runnerCardLabel: document.getElementById("runnerCardLabel"),
    runnerHymnal: document.getElementById("runnerHymnal"),
    runnerCloseBtn: document.getElementById("runnerCloseBtn"),

    supplementBanner: document.getElementById("supplementBanner"),
    dontSingBanner: document.getElementById("dontSingBanner"),
    dontSingBannerReason: document.getElementById("dontSingBannerReason"),
    detailTitle: document.getElementById("detailTitle"),
    detailAltTitles: document.getElementById("detailAltTitles"),
    detailFirstLine: document.getElementById("detailFirstLine"),
    detailAddSetlistBtn: document.getElementById("detailAddSetlistBtn"),
    detailMarkSungBtn: document.getElementById("detailMarkSungBtn"),
    detailListenBtn: document.getElementById("detailListenBtn"),
    detailHymnStudyLink: document.getElementById("detailHymnStudyLink"),
    songResourcesGroup: document.getElementById("songResourcesGroup"),
    detailLastSungBadge: document.getElementById("detailLastSungBadge"),

    sheetSection: document.getElementById("sheetSection"),
    scanStatusLabel: document.getElementById("scanStatusLabel"),
    zoomOutBtn: document.getElementById("zoomOutBtn"),
    zoomResetBtn: document.getElementById("zoomResetBtn"),
    zoomInBtn: document.getElementById("zoomInBtn"),
    loadHighResBtn: document.getElementById("loadHighResBtn"),
    fullscreenBtn: document.getElementById("fullscreenBtn"),
    sheetViewport: document.getElementById("sheetViewport"),
    sheetPages: document.getElementById("sheetPages"),
    noScanFallback: document.getElementById("noScanFallback"),
    fallbackHymnaryBtn: document.getElementById("fallbackHymnaryBtn"),

    detailCustomTags: document.getElementById("detailCustomTags"),
    addTagForm: document.getElementById("addTagForm"),
    newTagInput: document.getElementById("newTagInput"),
    existingTagsList: document.getElementById("existingTagsList"),
    startNoteSelect: document.getElementById("startNoteSelect"),
    songNotesInput: document.getElementById("songNotesInput"),
    dontSingCheckbox: document.getElementById("dontSingCheckbox"),
    dontSingReasonInput: document.getElementById("dontSingReasonInput"),
    songHistoryGroup: document.getElementById("songHistoryGroup"),
    detailSongHistoryList: document.getElementById("detailSongHistoryList"),

    alsoInGroup: document.getElementById("alsoInGroup"),
    detailAlsoIn: document.getElementById("detailAlsoIn"),
    topicsGroup: document.getElementById("topicsGroup"),
    detailTopics: document.getElementById("detailTopics"),
    scripturesGroup: document.getElementById("scripturesGroup"),
    detailScriptures: document.getElementById("detailScriptures"),

    creditsGroup: document.getElementById("creditsGroup"),
    detailCopyrightBadge: document.getElementById("detailCopyrightBadge"),
    detailCreditsList: document.getElementById("detailCreditsList"),

    lyricsGroup: document.getElementById("lyricsGroup"),
    lyricsDetails: document.getElementById("lyricsDetails"),
    lyricsCountBadge: document.getElementById("lyricsCountBadge"),
    detailLyrics: document.getElementById("detailLyrics"),
    lyricsReader: document.getElementById("lyricsReader"),
    lyricsReaderBody: document.getElementById("lyricsReaderBody"),
    lyricsReaderNumber: document.getElementById("lyricsReaderNumber"),
    lyricsReaderTitle: document.getElementById("lyricsReaderTitle"),
    lyricsBackBtn: document.getElementById("lyricsBackBtn"),
    lyricsSongBtn: document.getElementById("lyricsSongBtn"),

    manualKeyWrap: document.getElementById("manualKeyWrap"),
    manualKeySelect: document.getElementById("manualKeySelect"),
    stepButtons: Array.from(document.querySelectorAll(".btn-step")),
    holdPitchBtn: document.getElementById("holdPitchBtn"),
    holdPitchKey: document.getElementById("holdPitchKey"),
    holdPitchSub: document.getElementById("holdPitchSub"),
    startNoteBtn: document.getElementById("startNoteBtn"),
    arpeggioBtn: document.getElementById("arpeggioBtn"),

    openPitchPipeBtn: document.getElementById("openPitchPipeBtn"),
    pitchPipeModal: document.getElementById("pitchPipeModal"),
    closePitchPipeModalBtn: document.getElementById("closePitchPipeModalBtn"),
    masterKeyDial: document.getElementById("masterKeyDial"),
    pitchPipeActiveNote: document.getElementById("pitchPipeActiveNote"),
    pitchPipeActiveSub: document.getElementById("pitchPipeActiveSub"),

    fsOverlay: document.getElementById("fullscreenOverlay"),
    fsPrevHymnBtn: document.getElementById("fsPrevHymnBtn"),
    fsNextHymnBtn: document.getElementById("fsNextHymnBtn"),
    fsBookBadge: document.getElementById("fsBookBadge"),
    fsNumber: document.getElementById("fsNumber"),
    fsTitle: document.getElementById("fsTitle"),
    fsHoldPitchBtn: document.getElementById("fsHoldPitchBtn"),
    fsPitchKey: document.getElementById("fsPitchKey"),
    fsPitchSub: document.getElementById("fsPitchSub"),
    fsStartNoteBtn: document.getElementById("fsStartNoteBtn"),
    fsArpBtn: document.getElementById("fsArpBtn"),
    fsZoomOutBtn: document.getElementById("fsZoomOutBtn"),
    fsZoomResetBtn: document.getElementById("fsZoomResetBtn"),
    fsZoomInBtn: document.getElementById("fsZoomInBtn"),
    fsHighResBtn: document.getElementById("fsHighResBtn"),
    fsCloseBtn: document.getElementById("fsCloseBtn"),
    fsViewport: document.getElementById("fsViewport"),
    fsPages: document.getElementById("fsPages"),
	
	detailPlayTuneBtn: document.getElementById("detailPlayTuneBtn"),
    fsPlayTuneBtn: document.getElementById("fsPlayTuneBtn"),
    tunePlayerBar: document.getElementById("tunePlayerBar"),
    tpPlayPauseBtn: document.getElementById("tpPlayPauseBtn"),
    tpPlayIcon: document.getElementById("tpPlayIcon"),
    tpPauseIcon: document.getElementById("tpPauseIcon"),
    tpStopBtn: document.getElementById("tpStopBtn"),
    tpScrubSlider: document.getElementById("tpScrubSlider"),
    tpTimeLabel: document.getElementById("tpTimeLabel"),
    tpLoopBtn: document.getElementById("tpLoopBtn"),
    tpCloseBtn: document.getElementById("tpCloseBtn"),
    tpPartBtns: Array.from(document.querySelectorAll(".tp-part-btn")),
    tpPartModeBtn: document.getElementById("tpPartModeBtn"),
    tpVoiceBtn: document.getElementById("tpVoiceBtn"),
    tpToneBtn: document.getElementById("tpToneBtn"),
    tpTempoDownBtn: document.getElementById("tpTempoDownBtn"),
    tpTempoLabel: document.getElementById("tpTempoLabel"),
    tpTempoUpBtn: document.getElementById("tpTempoUpBtn"),
    tpShiftDownBtn: document.getElementById("tpShiftDownBtn"),
    tpShiftLabel: document.getElementById("tpShiftLabel"),
    tpShiftUpBtn: document.getElementById("tpShiftUpBtn"),

    // Modals
    quickJumpBtn: document.getElementById("quickJumpBtn"),
    quickJumpModal: document.getElementById("quickJumpModal"),
    closeQuickJumpBtn: document.getElementById("closeQuickJumpBtn"),
    cancelQuickJumpBtn: document.getElementById("cancelQuickJumpBtn"),
    quickJumpForm: document.getElementById("quickJumpForm"),
    quickJumpInput: document.getElementById("quickJumpInput"),
    quickJumpError: document.getElementById("quickJumpError"),
    quickJumpChoices: document.getElementById("quickJumpChoices"),

    addToSetlistModal: document.getElementById("addToSetlistModal"),
    closeAddToSetlistBtn: document.getElementById("closeAddToSetlistBtn"),
    cancelAddToSetlistBtn: document.getElementById("cancelAddToSetlistBtn"),
    addToSetlistForm: document.getElementById("addToSetlistForm"),
    addToSetlistSongLabel: document.getElementById("addToSetlistSongLabel"),
    targetSetlistSelect: document.getElementById("targetSetlistSelect"),
    inlineNewSetlistFields: document.getElementById("inlineNewSetlistFields"),
    inlineSetlistName: document.getElementById("inlineSetlistName"),
    inlineSetlistDate: document.getElementById("inlineSetlistDate"),
    targetSlotSelect: document.getElementById("targetSlotSelect"),

    songPickerModal: document.getElementById("songPickerModal"),
    songPickerTitle: document.getElementById("songPickerTitle"),
    closeSongPickerBtn: document.getElementById("closeSongPickerBtn"),
    songPickerInput: document.getElementById("songPickerInput"),
    pickerSlotRow: document.getElementById("pickerSlotRow"),
    pickerSlotSelect: document.getElementById("pickerSlotSelect"),
    songPickerResults: document.getElementById("songPickerResults"),
    pickerDueOnly: document.getElementById("pickerDueOnly"),

    finishServiceModal: document.getElementById("finishServiceModal"),
    finishServiceTitle: document.getElementById("finishServiceTitle"),
    finishServiceSummary: document.getElementById("finishServiceSummary"),
    finishServiceWarning: document.getElementById("finishServiceWarning"),
    finishSongList: document.getElementById("finishSongList"),
    addFinishSongBtn: document.getElementById("addFinishSongBtn"),
    closeFinishServiceBtn: document.getElementById("closeFinishServiceBtn"),
    cancelFinishServiceBtn: document.getElementById("cancelFinishServiceBtn"),
    saveFinishServiceBtn: document.getElementById("saveFinishServiceBtn"),

    markSungModal: document.getElementById("markSungModal"),
    closeMarkSungBtn: document.getElementById("closeMarkSungBtn"),
    cancelMarkSungBtn: document.getElementById("cancelMarkSungBtn"),
    markSungForm: document.getElementById("markSungForm"),
    markSungSongLabel: document.getElementById("markSungSongLabel"),
    markSungDateInput: document.getElementById("markSungDateInput"),
    markSungServiceInput: document.getElementById("markSungServiceInput"),
    scriptureModal: document.getElementById("scriptureModal"),
    scriptureModalTitle: document.getElementById("scriptureModalTitle"),
    scriptureModalVersion: document.getElementById("scriptureModalVersion"),
    closeScriptureModalBtn: document.getElementById("closeScriptureModalBtn"),
    doneScriptureModalBtn: document.getElementById("doneScriptureModalBtn"),
    scriptureModalBody: document.getElementById("scriptureModalBody"),
    scriptureModalExternalLink: document.getElementById("scriptureModalExternalLink"),
    elementPickerModal: document.getElementById("elementPickerModal"),
    closeElementPickerBtn: document.getElementById("closeElementPickerBtn"),
    elementPickerList: document.getElementById("elementPickerList"),
    toggleElementsBtn: document.getElementById("toggleElementsBtn"),
    elementPickerTitle: document.getElementById("elementPickerTitle"),
    pickSongFromAddBtn: document.getElementById("pickSongFromAddBtn"),
    listenModal: document.getElementById("listenModal"),
    listenModalTitle: document.getElementById("listenModalTitle"),
    closeListenModalBtn: document.getElementById("closeListenModalBtn"),
    listenVideoFrame: document.getElementById("listenVideoFrame"),
    appToast: document.getElementById("appToast"),
  };

  // =========================================================================
  // Helpers & Date Formatting
  // =========================================================================
  function normalizeBibleVersion(ver) {
    const v = String(ver || "KJV").trim().toUpperCase();
    if (v === "NASV") return "NASB";
    return Object.prototype.hasOwnProperty.call(BIBLE_TRANSLATIONS, v) ? v : "KJV";
  }

  function loadJSON(key, fallback) {
    try {
      const raw = libraryStorage.getItem(key);
      if (raw === null) return fallback;
      const field = storedFields[key];
      const parsed = JSON.parse(raw);
      return window.SongLeaderMerge.normalize({ [field]: parsed }, window.SongLeaderPlan.defaults)[field];
    } catch (_) {
      profiles.damaged();
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      libraryStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  }

  function makeId(prefix = "id") {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function getTodayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getNextSundayISO() {
    const d = new Date();
    const diff = (7 - d.getDay()) % 7;
    d.setDate(d.getDate() + diff);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function parseISODateLocal(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function formatDisplayDate(iso) {
    const dt = parseISODateLocal(iso);
    if (!dt) return iso || "";
    return dt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }

  function formatRecency(iso) {
    const dt = parseISODateLocal(iso);
    if (!dt) return null;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((today - dt) / 86400000);

    if (diffDays < 0) return { text: `Scheduled ${dt.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`, recent: false };
    if (diffDays === 0) return { text: "Sung today", recent: true };
    if (diffDays === 1) return { text: "Sung yesterday", recent: true };
    if (diffDays < 7) return { text: `Sung ${diffDays}d ago`, recent: true };
    const wks = Math.floor(diffDays / 7);
    if (wks <= 6) return { text: `Sung ${wks} wk${wks === 1 ? "" : "s"} ago`, recent: wks <= 3 };
    return { text: `Sung ${dt.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`, recent: false };
  }

  function rebuildLastSungMap() {
    const map = new Map();
    for (const entry of state.history) {
      const id = String(entry.hymnId);
      const prev = map.get(id);
      if (!prev || (entry.date && entry.date > prev)) {
        map.set(id, entry.date);
      }
    }
    state.lastSungMap = map;
  }

  function normalizeTopicKey(str) {
    return (str || "")
      .toLowerCase()
      .replace(/[’'`]/g, "'")
      .replace(/\s*:\s*/g, ":")
      .replace(/\s+/g, " ")
      .trim();
  }

  function parseKeyString(keyStr) {
    if (!keyStr || !keyStr.trim()) return null;
    const cleaned = keyStr.trim();
    const match = cleaned.match(/^([A-Ga-g])([♭♯b#])?\s*(.*)$/);
    if (!match) return null;

    const rawLetter = match[1];
    const accidental = match[2] || "";
    const rest = (match[3] || "").toLowerCase();

    const noteKey = rawLetter.toUpperCase() + accidental.replace("♯", "#").replace("♭", "b");
    const semitone = NOTE_TO_SEMITONE[noteKey];
    if (semitone === undefined) return null;

    const isMinor =
      rest.includes("minor") ||
      (rawLetter === rawLetter.toLowerCase() && !rest.includes("major"));

    return {
      semitone,
      isMinor,
      displayNote: SEMITONE_TO_NAME[semitone],
    };
  }

  function formatKeyBadge(keyStr) {
    const parsed = parseKeyString(keyStr);
    if (!parsed) return "—";
    return parsed.isMinor ? `${parsed.displayNote} Min` : parsed.displayNote;
  }

  function getSongBaseKey(hymn) {
    if (!hymn) return "";
    if (hymn.key && hymn.key.trim()) return hymn.key.trim();
    const saved = state.manualKeys[hymn.id];
    return (typeof saved === "string" && saved.trim()) ? saved.trim() : "";
  }

  function bookHasAnyScans(bookId) {
    const list = state.bookCache.get(bookId);
    if (!Array.isArray(list) || list.length === 0) return false;
    return list.some((h) => h.has_scan);
  }

  function getEffectiveKeyForHymn(hymn) {
    if (!hymn) return "—";
    const baseKey = getSongBaseKey(hymn);
    const parsed = parseKeyString(baseKey);
    if (!parsed) return "—";
    const shift = state.transpositions[hymn.id] || 0;
    const semitone = ((parsed.semitone + shift) % 12 + 12) % 12;
    const name = SEMITONE_TO_NAME[semitone];
    return parsed.isMinor ? `${name} Min` : name;
  }

  function isSupplement(hymn) {
    return hymn && hymn.bookId === "pftl" && typeof hymn.number === "number" && hymn.number > 900;
  }

  function getActiveBookIds() {
    if (!state.multiBookMode) {
      return [state.primaryHymnal];
    }
    const valid = (Array.isArray(state.enabledHymnals) ? state.enabledHymnals : []).filter((id) => Boolean(HYMNALS[id]));
    return valid.length > 0 ? valid : [state.primaryHymnal];
  }

  function isMultiBookActive() {
    return state.multiBookMode && getActiveBookIds().length > 1;
  }

  function getBookIdFromHymnId(hymnId) {
    const s = String(hymnId || "");
    const colonIdx = s.indexOf(":");
    if (colonIdx > 0) {
      const prefix = s.slice(0, colonIdx).toLowerCase();
      if (HYMNALS[prefix]) return prefix;
    }
    return "pftl";
  }

  function shouldShowBookBadgeForHymn(hymn) {
    if (!hymn) return false;
    if (isMultiBookActive()) return true;
    return hymn.bookId !== state.primaryHymnal;
  }

  function updateHymnalSettingsUI() {
    const activeIds = getActiveBookIds();
    const multi = isMultiBookActive();

    if (el.primaryHymnalSelect) el.primaryHymnalSelect.value = state.primaryHymnal;
    if (el.primaryHymnalRow) el.primaryHymnalRow.classList.toggle("hidden", state.multiBookMode);
    if (el.multiBookToggle) el.multiBookToggle.checked = state.multiBookMode;
    if (el.multiBookList) el.multiBookList.classList.toggle("hidden", !state.multiBookMode);

    el.multiBookCheckboxes.forEach((cb) => {
      cb.checked = activeIds.includes(cb.value);
    });

    // Show 901+ Supplement toggle only when PFTL is active
    if (el.showSupplementRow) {
      el.showSupplementRow.classList.toggle("hidden", !activeIds.includes("pftl"));
    }

    // Update top header title
    if (el.brandTitle) {
      if (multi) {
        el.brandTitle.textContent = "Song Leader";
      } else {
        const b = HYMNALS[activeIds[0]] || HYMNALS.pftl;
        el.brandTitle.textContent = b.name;
      }
      requestAnimationFrame(fitBrandTitle);
      }
      document.title = document.documentElement.dataset.review ? "Song Leader Test · PR 46" : multi ? "Song Leader" : `${(HYMNALS[activeIds[0]] || HYMNALS.pftl).name} — Song Leader`;

    // Update Book Filter dropdown on home screen
    if (multi) {
      el.bookFilterRow.classList.remove("hidden");
      const prev = state.activeBookFilter;
      el.bookFilterSelect.innerHTML = '<option value="all">All Enabled Books</option>';
      activeIds.forEach((id) => {
        const b = HYMNALS[id];
        const opt = document.createElement("option");
        opt.value = id;
        opt.textContent = `${b.code} — ${b.name}`;
        el.bookFilterSelect.appendChild(opt);
      });
      state.activeBookFilter = (prev !== "all" && activeIds.includes(prev)) ? prev : "all";
      el.bookFilterSelect.value = state.activeBookFilter;
    } else {
      state.activeBookFilter = "all";
      el.bookFilterRow.classList.add("hidden");
    }
  }

  function normalizeForSearch(str) {
    return (str || "")
      .toLowerCase()
      .replace(/[’'`]/g, "'")
      .replace(/[^\w\s']/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function getAllUniqueCustomTags() {
    const set = new Set();
    Object.values(state.customTags).forEach((arr) => {
      if (Array.isArray(arr)) {
        arr.forEach((t) => {
          if (t && t.trim()) set.add(t.trim());
        });
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  }

  function refreshTagSelectorsAndStats() {
    const allTags = getAllUniqueCustomTags();

    el.existingTagsList.innerHTML = "";
    allTags.forEach((t) => {
      const opt = document.createElement("option");
      opt.value = t;
      el.existingTagsList.appendChild(opt);
    });

    if (allTags.length > 0) {
      el.tagFilterRow.classList.remove("hidden");
      const currentVal = state.activeCustomTag;
      el.tagFilterSelect.innerHTML = '<option value="">All Custom Tags</option>';
      allTags.forEach((t) => {
        const opt = document.createElement("option");
        opt.value = t;
        opt.textContent = t;
        el.tagFilterSelect.appendChild(opt);
      });
      if (currentVal && allTags.includes(currentVal)) {
        el.tagFilterSelect.value = currentVal;
      } else {
        state.activeCustomTag = "";
        el.tagFilterSelect.value = "";
      }
      el.clearTagFilterBtn.classList.toggle("hidden", !state.activeCustomTag);
    } else {
      state.activeCustomTag = "";
      el.tagFilterRow.classList.add("hidden");
    }

    el.statFavCount.textContent = String(state.favorites.size);
    el.statTagCount.textContent = String(allTags.length);
    el.statDontSingCount.textContent = String(Object.keys(state.dontSing).length);
    el.statSetlistsCount.textContent = String(state.setlists.length);
    el.statHistoryCount.textContent = String(state.history.length);
    el.statNotesCount.textContent = String(
      Object.values(state.notes).filter((n) => n && n.trim()).length
    );
  }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.darkMode ? "dark" : "light");
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute("content", state.darkMode ? "#5E1722" : "#7A1F2B");
    }
    if (el.darkModeToggle) {
      el.darkModeToggle.checked = state.darkMode;
    }
  }

  async function syncWakeLock() {
    const shouldHold = state.keepAwake && (Boolean(state.runner) || state.isFullscreen);
    if (!("wakeLock" in navigator)) return;

    if (shouldHold && document.visibilityState === "visible") {
      if (!state.wakeLockSentinel) {
        try {
          state.wakeLockSentinel = await navigator.wakeLock.request("screen");
          state.wakeLockSentinel.addEventListener("release", () => {
            state.wakeLockSentinel = null;
          });
        } catch (_) {}
      }
    } else if (!shouldHold && state.wakeLockSentinel) {
      try {
        await state.wakeLockSentinel.release();
      } catch (_) {}
      state.wakeLockSentinel = null;
    }
  }

  function extractBibleBook(ref) {
    const m = String(ref || "").trim().match(/^([1-3]?\s*[a-zA-Z.\s]+?)\s+\d/);
    if (!m) return "";
    let bk = m[1].replace(/\./g, "").replace(/\s+/g, " ").trim();
    if (/^psalm$/i.test(bk)) bk = "Psalms";
    return bk;
  }

  function daysSinceISO(iso) {
    const dt = parseISODateLocal(iso);
    if (!dt) return Infinity;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((today - dt) / 86400000);
  }

  function fitBrandTitle() {
    const titleEl = el.brandTitle;
    if (!titleEl) return;
    // Reset any previous inline override so we start from the natural CSS size
    titleEl.style.fontSize = "";
    const available = titleEl.clientWidth;
    if (available <= 0) return;

    let sizePx = parseFloat(window.getComputedStyle(titleEl).fontSize) || 21;
    const minPx = 14;
    while (titleEl.scrollWidth > titleEl.clientWidth + 1 && sizePx > minPx) {
      sizePx -= 0.5;
      titleEl.style.fontSize = `${sizePx}px`;
    }
  }

  function applyReadability() {
    document.documentElement.setAttribute("data-readability", state.readability === "large" ? "large" : "small");
    if (el.readabilitySelect) {
      el.readabilitySelect.value = state.readability;
    }
    requestAnimationFrame(fitBrandTitle);
  }

  function isFavoriteDue(hymn) {
    const lastDate = state.lastSungMap.get(hymn.id);
    return state.favorites.has(hymn.id) && (!lastDate || daysSinceISO(lastDate) >= 90);
  }

  function getBrowsableHymns() {
    return state.hymns.filter((h) => {
      if (!state.showSupplement && isSupplement(h)) return false;
      if (state.hideDontSing && state.dontSing[h.id]) return false;
      return true;
    });
  }

  function updateHymnNavButtons() {
    const service = state.runner && getSetlistById(state.runner.setlistId);
    const list = service ? service.items : getBrowsableHymns();
    const idx = service ? state.runner.index : list.findIndex((h) => h.id === state.selectedId);
    const hasPrev = idx > 0;
    const hasNext = idx >= 0 && idx < list.length - 1;

    if (el.prevHymnBtn) el.prevHymnBtn.disabled = !hasPrev;
    if (el.nextHymnBtn) el.nextHymnBtn.disabled = !hasNext;
    if (el.fsPrevHymnBtn) el.fsPrevHymnBtn.disabled = !hasPrev;
    if (el.fsNextHymnBtn) el.fsNextHymnBtn.disabled = !hasNext;
  }

  function navigateHymnByOffset(delta) {
    if (state.runner) {
      const { setlistId, index } = state.runner;
      startPodiumAt(setlistId, index + delta);
      return;
    }
    if (!state.selectedId) return;
    const list = getBrowsableHymns();
    const idx = list.findIndex((h) => h.id === state.selectedId);
    if (idx < 0) return;
    const target = list[idx + delta];
    if (!target) return;

    const wasFs = state.isFullscreen;
    openSong(target.id);
    if (wasFs) {
      if (target.has_scan) {
        openFullscreen();
      } else {
        closeFullscreen();
      }
    }
  }

  function buildBibleComUrl(scriptureRef, versionKey = state.bibleVersion) {
    const ref = String(scriptureRef || "").trim();
    const ver = normalizeBibleVersion(versionKey);
    const cfg = BIBLE_TRANSLATIONS[ver] || BIBLE_TRANSLATIONS.KJV;
    const match = ref.match(/^([1-3]?\s*[a-zA-Z.\s]+?)\s+(\d+)(?::([\d\-,\s]+))?$/);
    if (!match) {
      return `https://www.bible.com/search/bible?q=${encodeURIComponent(ref)}`;
    }

    const bookKey = match[1].toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim();
    const bookCode = USFM_BOOKS[bookKey];
    const chapter = match[2];
    const verses = match[3] ? `.${match[3].replace(/\s+/g, "")}` : "";

    if (!bookCode) {
      return `https://www.bible.com/search/bible?q=${encodeURIComponent(ref)}`;
    }
    return `https://www.bible.com/bible/${cfg.versionId}/${bookCode}.${chapter}${verses}.${ver}`;
  }

  function extractYouTubeId(url) {
    if (!url) return "";
    const m = String(url).match(/(?:[?&]v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : "";
  }

  function openListenModal(hymn) {
    if (!hymn || !hymn.youtube_url || !el.listenModal) return;
    const vid = extractYouTubeId(hymn.youtube_url);
    if (!vid) {
      window.open(hymn.youtube_url, "_blank", "noopener,noreferrer");
      return;
    }
    pitchPipe.stopSustained();
    pitchPipe.stopArpeggio();
    el.listenModalTitle.textContent = `#${hymn.number_str} · ${hymn.title}`;
    el.listenVideoFrame.src = `https://www.youtube-nocookie.com/embed/${vid}?rel=0`;
    el.listenModal.classList.remove("hidden");
  }

  function closeListenModal() {
    if (!el.listenModal) return;
    el.listenModal.classList.add("hidden");
    if (el.listenVideoFrame) el.listenVideoFrame.src = "";
  }

  function closeScriptureModal() {
    if (el.scriptureModal) el.scriptureModal.classList.add("hidden");
  }

  function renderScripturePayload(payload) {
    el.scriptureModalTitle.textContent = payload.reference;
    el.scriptureModalVersion.textContent = payload.translation;
    el.scriptureModalBody.innerHTML = "";

    const p = document.createElement("p");
    p.className = "scripture-verse-text";

    if (Array.isArray(payload.verses) && payload.verses.length > 0) {
      payload.verses.forEach((v, idx) => {
        if (idx > 0) p.appendChild(document.createTextNode(" "));
        const num = document.createElement("span");
        num.className = "scripture-verse-num";
        num.textContent = String(v.verse);
        p.appendChild(num);
        const clean = String(v.text || "").replace(/\n+/g, " ").replace(/\s{2,}/g, " ").trim();
        p.appendChild(document.createTextNode(clean));
      });
    } else {
      p.textContent = payload.text || "";
    }

    el.scriptureModalBody.appendChild(p);
  }

  async function openScriptureInline(scriptureRef, versionKey) {
    const ver = normalizeBibleVersion(versionKey);
    const cfg = BIBLE_TRANSLATIONS[ver];
    const fallbackUrl = buildBibleComUrl(scriptureRef, ver);

    if (!cfg || cfg.mode !== "inline") {
      window.open(fallbackUrl, "_blank", "noopener,noreferrer");
      return;
    }

    el.scriptureModalTitle.textContent = scriptureRef;
    el.scriptureModalVersion.textContent = cfg.label;
    el.scriptureModalExternalLink.href = fallbackUrl;
    el.scriptureModalBody.innerHTML = '<p class="scripture-loading">Loading passage…</p>';
    el.scriptureModal.classList.remove("hidden");

    const cacheKey = `${cfg.apiId}:${String(scriptureRef).trim().toLowerCase()}`;
    if (scriptureCache.has(cacheKey)) {
      renderScripturePayload(scriptureCache.get(cacheKey));
      return;
    }

    try {
      const apiUrl = `https://bible-api.com/${encodeURIComponent(scriptureRef)}?translation=${cfg.apiId}`;
      const res = await fetch(apiUrl);
      if (!res.ok) throw new Error("Passage not found");
      const data = await res.json();

      const payload = {
        reference: data.reference || scriptureRef,
        translation: data.translation_name || cfg.label,
        verses: Array.isArray(data.verses) ? data.verses : [],
        text: String(data.text || "").replace(/\n+/g, " ").replace(/\s{2,}/g, " ").trim(),
      };
      scriptureCache.set(cacheKey, payload);
      renderScripturePayload(payload);
    } catch (_) {
      el.scriptureModalBody.innerHTML =
        '<p class="scripture-error">Could not load this passage inline. Use the link below to read it on Bible.com.</p>';
    }
  }

  function applySearchFooterVisibility() {
  if (el.listLegalFooter) {
    el.listLegalFooter.classList.toggle("is-hidden-footer", state.hideSearchFooter);
  }
  if (el.hideSearchFooterToggle) {
    el.hideSearchFooterToggle.checked = state.hideSearchFooter;
  }
}

  function applyHideTopicFilters() {
    document.documentElement.dataset.hideTopicFilters = state.hideTopicFilters ? "true" : "false";
    if (el.hideTopicFiltersToggle) {
      el.hideTopicFiltersToggle.checked = state.hideTopicFilters;
    }
    if (state.hideTopicFilters && state.topicCategory !== "all") {
      state.topicCategory = "all";
      el.topicTabs.forEach((tab) => {
        const active = tab.dataset.category === "all";
        tab.classList.toggle("active", active);
        tab.setAttribute("aria-selected", String(active));
      });
    }
  }

  function updateHeaderSubtitle() {
    // Header subtitle removed for a cleaner, larger title
  }

  function prepareBookData(bookId, rawList) {
    const bookMeta = HYMNALS[bookId] || HYMNALS.pftl;
    const cleaned = rawList.map((h) => {
      const num = typeof h.number === "number" ? h.number : parseInt(h.number_str || h.id, 10) || null;
      const numStr = String(h.number_str || num || h.id);
      const id = bookId === "pftl" ? String(h.id || numStr) : (String(h.id || "").includes(":") ? String(h.id) : `${bookId}:${numStr}`);
      const altTitles = Array.isArray(h.alt_titles) ? h.alt_titles : [];
      const topics = Array.isArray(h.topics) ? h.topics : [];
      const scriptures = Array.isArray(h.scriptures) ? h.scriptures : [];
      const scanUrls = Array.isArray(h.scan_urls) ? h.scan_urls : [];
// Copyright guard: sheet music is shown only for public-domain songs.
// Any other status (copyrighted, blank, or unknown) is treated exactly
// as if the song had no scan URLs at all.
const isPublicDomain =
  String(h.copyright_status || "").trim().toLowerCase() === "public_domain";
const visibleScanUrls = isPublicDomain ? scanUrls : [];

      return {
        ...h,
        id,
        bookId,
        bookCode: bookMeta.code,
        bookName: bookMeta.name,
        number: num,
        number_str: numStr,
        // Cross-references arrive in two shapes: the older files use
        // {book, id, num}, the newer ones use {book, id, number,
        // number_str, title}. Normalize to {book, id, num} so the
        // "Also in" badges always have a number to show.
        also_in: (Array.isArray(h.also_in) ? h.also_in : []).map((ref) => {
          const refNum = String(ref.num ?? ref.number_str ?? ref.number ?? "");
          const refIdRaw = String(ref.id || "");
          const refId = refIdRaw.includes(":") || ref.book === "pftl" ? refIdRaw : `${ref.book}:${refNum}`;
          return { book: ref.book, id: refId, num: refNum };
        }),
        title: h.title || h.first_line || `Hymn #${numStr}`,
        alt_titles: altTitles,
        first_line: h.first_line || "",
        key: h.key || "",
        topics,
        scriptures,
        scan_urls: visibleScanUrls,
        has_scan: visibleScanUrls.length > 0,
        is_public_domain: isPublicDomain,
        _numStr: numStr.toLowerCase(),
        _titleNorm: normalizeForSearch(h.title),
        _altNorm: normalizeForSearch(altTitles.join(" ")),
        _firstLineNorm: normalizeForSearch(h.first_line),
        _metaNorm: normalizeForSearch([...topics, ...scriptures, bookMeta.code, bookMeta.name].join(" ")),
        _topicSet: new Set(topics.map(normalizeTopicKey)),
      };
    });

    cleaned.sort((a, b) => {
      const na = a.number ?? 999999;
      const nb = b.number ?? 999999;
      if (na !== nb) return na - nb;
      return a.number_str.localeCompare(b.number_str);
    });

    state.bookCache.set(bookId, cleaned);
    cleaned.forEach((h) => state.hymnMap.set(h.id, h));
    return cleaned;
  }

  let pdLyricsCache = null;
  let pdLyricsPromise = null;

  async function loadPdLyrics() {
    if (pdLyricsCache) return pdLyricsCache;
    if (!pdLyricsPromise) {
      pdLyricsPromise = fetch("./pd_lyrics.json")
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .then((data) => {
          pdLyricsCache = data || { by_id: {}, lyrics: {} };
          return pdLyricsCache;
        })
        .catch(() => {
          pdLyricsPromise = null;
          return null;
        });
    }
    return pdLyricsPromise;
  }

  // =========================================================================
  // MIDI Tune Player (Voice = Self-Hosted SoundFont, Tone = Offline Web Audio)
  // =========================================================================
  let pdMidiIndexCache = null;
  let pdMidiIndexPromise = null;
  const midiTuneCache = new Map();

  async function loadPdMidiIndex() {
    if (pdMidiIndexCache) return pdMidiIndexCache;
    if (!pdMidiIndexPromise) {
      pdMidiIndexPromise = fetch("./pd_midi_index.json")
        .then((res) => (res.ok ? res.json() : { by_id: {} }))
        .then((data) => {
          pdMidiIndexCache = data || { by_id: {} };
          return pdMidiIndexCache;
        })
        .catch(() => {
          pdMidiIndexPromise = null;
          return { by_id: {} };
        });
    }
    return pdMidiIndexPromise;
  }

  function getMidiSlugFromIndex(hymn, indexData) {
    if (!hymn || !hymn.is_public_domain || !indexData || !indexData.by_id) return "";
    const bookCode = String(hymn.bookId || hymn.bookCode || "").toLowerCase();
    const numStr = String(hymn.number_str || hymn.number || "").trim();
    return (
      indexData.by_id[`${bookCode}:${numStr}`] ||
      indexData.by_id[String(hymn.id || "").toLowerCase()] ||
      ""
    );
  }

  const tpState = {
    slug: "",
    notes: [],      // [{ start, dur, note, part }]
    duration: 0,
    isPlaying: false,
    offsetSec: 0,
    startedAtCtx: 0,
    tempo: 1.0,
    loop: false,
    voiceMode: "voice", // "voice" | "tone"
    activePart: null,   // null (all) | 0 (S) | 1 (A) | 2 (T) | 3 (B)
    partMode: "focus",  // "focus" | "solo"
    sfInstrument: null,
    sfLoading: false,
    activeStops: [],
    rafId: null,
  };

  function formatTuneTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, "0")}`;
  }

  function assignSatbParts(rawNotes) {
    const out = [];
    let i = 0;
    while (i < rawNotes.length) {
      const startRef = rawNotes[i][0];
      const group = [];
      while (i < rawNotes.length && rawNotes[i][0] - startRef <= 0.035) {
        group.push(rawNotes[i]);
        i++;
      }
      group.sort((a, b) => b[2] - a[2]); // highest pitch first
      const len = group.length;
      group.forEach(([start, dur, note], idx) => {
        let part = 0;
        if (len >= 4) part = Math.min(3, idx);
        else if (len === 3) part = idx === 0 ? 0 : idx === 1 ? 1 : 3;
        else if (len === 2) part = idx === 0 ? 0 : 3;
        out.push({ start, dur, note, part });
      });
    }
    return out;
  }

  function getPartGainMultiplier(partIdx) {
    if (tpState.activePart === null) return 1.0;
    if (partIdx === tpState.activePart) return tpState.partMode === "focus" ? 1.15 : 1.0;
    return tpState.partMode === "focus" ? 0.22 : 0.0;
  }

  function getCurrentTunePosition() {
    if (!tpState.isPlaying || !pitchPipe.ctx) return tpState.offsetSec;
    const elapsed = (pitchPipe.ctx.currentTime - tpState.startedAtCtx) * tpState.tempo;
    return Math.min(tpState.duration, Math.max(0, tpState.offsetSec + elapsed));
  }

  function clearScheduledTuneAudio() {
    if (tpState.rafId) {
      cancelAnimationFrame(tpState.rafId);
      tpState.rafId = null;
    }
    tpState.activeStops.forEach((fn) => {
      try { fn(); } catch (_) {}
    });
    tpState.activeStops = [];
  }

  function syncTunePlayerUI() {
    const playing = tpState.isPlaying;
    el.tpPlayPauseBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
    if (el.tpPlayIcon) el.tpPlayIcon.classList.toggle("hidden", playing);
    if (el.tpPauseIcon) el.tpPauseIcon.classList.toggle("hidden", !playing);
    if (el.fsPlayTuneBtn) el.fsPlayTuneBtn.textContent = playing ? "❚❚ Tune" : "▶ Tune";
    if (el.tpLoopBtn) {
      el.tpLoopBtn.classList.toggle("active", tpState.loop);
      el.tpLoopBtn.setAttribute("aria-pressed", String(tpState.loop));
    }
    if (el.tpVoiceBtn) el.tpVoiceBtn.classList.toggle("active", tpState.voiceMode === "voice");
    if (el.tpToneBtn) el.tpToneBtn.classList.toggle("active", tpState.voiceMode === "tone");
    if (el.tpPartModeBtn) {
      el.tpPartModeBtn.textContent = tpState.partMode === "solo" ? "Solo" : "Focus";
      el.tpPartModeBtn.classList.toggle("active", tpState.activePart !== null);
    }
    if (el.tpPartBtns) {
      el.tpPartBtns.forEach((b) => {
        const selected = tpState.activePart === Number(b.dataset.part);
        b.classList.toggle("active", selected);
        b.setAttribute("aria-pressed", String(selected));
      });
    }
    if (el.tpTempoLabel) el.tpTempoLabel.textContent = `${tpState.tempo.toFixed(2).replace(/0$/, "")}x`;
    const shift = state.selectedId ? (state.transpositions[state.selectedId] || 0) : 0;
    if (el.tpShiftLabel) el.tpShiftLabel.textContent = shift > 0 ? `+${shift}` : String(shift);

    const pos = getCurrentTunePosition();
    if (el.tpScrubSlider) {
      el.tpScrubSlider.max = String(tpState.duration || 1);
      el.tpScrubSlider.value = String(pos);
    }
    if (el.tpTimeLabel) {
      el.tpTimeLabel.textContent = `${formatTuneTime(pos)} / ${formatTuneTime(tpState.duration)}`;
    }
  }

  function scheduleToneNote(ctx, midiNote, start, dur, gainAmt) {
    const freq = pitchPipe.midiToFreq(midiNote);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(0.075 * gainAmt, start + 0.025);
    env.gain.setValueAtTime(0.075 * gainAmt, Math.max(start + 0.025, start + dur - 0.04));
    env.gain.linearRampToValueAtTime(0.0001, start + dur + 0.03);

    const osc1 = ctx.createOscillator();
    osc1.type = "triangle";
    osc1.frequency.setValueAtTime(freq, start);

    const osc2 = ctx.createOscillator();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(freq * 2, start);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.3, start);

    osc1.connect(env);
    osc2.connect(g2);
    g2.connect(env);
    env.connect(ctx.destination);

    osc1.start(start);
    osc2.start(start);
    osc1.stop(start + dur + 0.05);
    osc2.stop(start + dur + 0.05);

    tpState.activeStops.push(() => {
      try { osc1.stop(); osc2.stop(); } catch (_) {}
    });
  }

  async function ensureSoundFontLoaded(ctx) {
    if (tpState.sfInstrument) return tpState.sfInstrument;
    if (typeof window.Soundfont === "undefined") return null;
    if (tpState.sfLoading) return null;
    tpState.sfLoading = true;
    try {
      tpState.sfInstrument = await window.Soundfont.instrument(ctx, "choir_aahs", {
        nameToUrl: () => "./vendor/choir_aahs-mp3.js",
      });
      return tpState.sfInstrument;
    } catch (_) {
      return null;
    } finally {
      tpState.sfLoading = false;
    }
  }

  async function startTunePlayback(fromSec) {
    if (!tpState.notes.length) return;
    pitchPipe.stopSustained();
    pitchPipe.stopArpeggio();
    clearScheduledTuneAudio();

    const ctx = pitchPipe.ensureContext();
    let useVoice = tpState.voiceMode === "voice";
    if (useVoice && !tpState.sfInstrument) {
      showToast("Loading Voice...", 1400);
      const inst = await ensureSoundFontLoaded(ctx);
      if (!inst) {
        useVoice = false;
        tpState.voiceMode = "tone";
        showToast("Offline: switched to Tone", 2000);
      }
    }

    const offset = Math.max(0, Math.min(tpState.duration, fromSec ?? tpState.offsetSec));
    tpState.offsetSec = offset;
    tpState.startedAtCtx = ctx.currentTime + 0.05;
    tpState.isPlaying = true;

    const shift = state.selectedId ? (state.transpositions[state.selectedId] || 0) : 0;

    tpState.notes.forEach((n) => {
      const noteEnd = n.start + n.dur;
      if (noteEnd <= offset) return;
      const mult = getPartGainMultiplier(n.part);
      if (mult <= 0.001) return;

      const relStart = Math.max(0, n.start - offset) / tpState.tempo;
      const playDur = (n.start < offset ? noteEnd - offset : n.dur) / tpState.tempo;
      const when = tpState.startedAtCtx + relStart;
      const midiNote = n.note + shift;

      if (useVoice && tpState.sfInstrument) {
        const node = tpState.sfInstrument.play(midiNote, when, {
          duration: playDur,
          gain: 0.65 * mult,
        });
        tpState.activeStops.push(() => {
          try { node.stop(); } catch (_) {}
        });
      } else {
        scheduleToneNote(ctx, midiNote, when, playDur, mult);
      }
    });

    const tick = () => {
      if (!tpState.isPlaying) return;
      const pos = getCurrentTunePosition();
      if (pos >= tpState.duration - 0.05) {
        if (tpState.loop) {
          startTunePlayback(0);
          return;
        }
        stopTunePlayback();
        return;
      }
      if (el.tpScrubSlider) el.tpScrubSlider.value = String(pos);
      if (el.tpTimeLabel) el.tpTimeLabel.textContent = `${formatTuneTime(pos)} / ${formatTuneTime(tpState.duration)}`;
      tpState.rafId = requestAnimationFrame(tick);
    };
    tpState.rafId = requestAnimationFrame(tick);
    syncTunePlayerUI();
  }

  function pauseTunePlayback() {
    if (!tpState.isPlaying) return;
    tpState.offsetSec = getCurrentTunePosition();
    tpState.isPlaying = false;
    clearScheduledTuneAudio();
    syncTunePlayerUI();
  }

  function stopTunePlayback() {
    tpState.isPlaying = false;
    tpState.offsetSec = 0;
    clearScheduledTuneAudio();
    syncTunePlayerUI();
  }

  function reanchorTuneIfPlaying() {
    if (tpState.isPlaying) {
      const pos = getCurrentTunePosition();
      startTunePlayback(pos);
    } else {
      syncTunePlayerUI();
    }
  }

  async function loadTuneForCurrentSong() {
    const hymn = state.hymnMap.get(state.selectedId);
    if (!hymn) return false;
    const idxData = await loadPdMidiIndex();
    const slug = getMidiSlugFromIndex(hymn, idxData);
    if (!slug) return false;

    if (tpState.slug === slug && tpState.notes.length > 0) return true;

    let raw = midiTuneCache.get(slug);
    if (!raw) {
      try {
        const res = await fetch(`./midi/${slug}.json`);
        if (!res.ok) return false;
        raw = await res.json();
        midiTuneCache.set(slug, raw);
      } catch (_) {
        return false;
      }
    }

    if (state.selectedId !== hymn.id) return false;
    tpState.slug = slug;
    tpState.duration = raw.d || 0;
    tpState.notes = assignSatbParts(raw.n || []);
    tpState.offsetSec = 0;
    syncTunePlayerUI();
    return tpState.notes.length > 0;
  }

  function setPracticeOpen(open) {
    el.tunePlayerBar.classList.toggle("hidden", !open);
    el.detailPlayTuneBtn.classList.toggle("is-active", open);
    el.detailPlayTuneBtn.setAttribute("aria-expanded", String(open));
  }

  async function updateTuneAvailabilityForSong(hymn) {
    stopTunePlayback();
    tpState.slug = "";
    tpState.notes = [];
    tpState.duration = 0;
    setPracticeOpen(false);
    el.detailPlayTuneBtn.classList.add("hidden");
    if (el.fsPlayTuneBtn) el.fsPlayTuneBtn.classList.add("hidden");

    if (!hymn || !hymn.is_public_domain) return;
    const expectedId = hymn.id;
    const idxData = await loadPdMidiIndex();
    if (state.selectedId !== expectedId) return;

    const slug = getMidiSlugFromIndex(hymn, idxData);
    if (slug) {
      if (el.detailPlayTuneBtn) el.detailPlayTuneBtn.classList.remove("hidden");
      if (el.fsPlayTuneBtn) el.fsPlayTuneBtn.classList.remove("hidden");
    }
  }

  // Share the same public-domain check and book-specific lookup across all lyric views.
  function getLyricSections(hymn, data = pdLyricsCache) {
    if (!hymn?.is_public_domain || !data?.by_id) return [];
    const book = String(hymn.bookId || hymn.bookCode || "").toLowerCase();
    const number = String(hymn.number_str || hymn.number || "").trim();
    const slug = data.by_id[`${book}:${number}`] || data.by_id[String(hymn.id).toLowerCase()];
    const sections = slug && data.lyrics?.[slug]?.sections;
    return Array.isArray(sections) ? sections : [];
  }

  // Multiple books can share a lyric entry. Normalize each verse just once.
  const lyricIndex = new WeakMap();
  function searchableLyrics(hymn) {
    const sections = getLyricSections(hymn);
    if (!sections.length) return [];
    if (!lyricIndex.has(sections)) {
      const indexed = sections.map(({ label, text }) => {
        // Some transcripts include a source credit after the final verse.
        const words = String(text || "").split(/\nSource:/i)[0].replace(/\[(chorus|refrain)\]/gi, "").trim();
        return { label, text: words, normalized: normalizeForSearch(words) };
      });
      lyricIndex.set(sections, indexed.filter(s => s.normalized));
    }
    return lyricIndex.get(sections);
  }

  // Match the normalized words against the original punctuation and line breaks.
  function appendLyricText(node, text, query, excerpt = false) {
    if (!query) {
      node.textContent = text;
      return;
    }
    // normalizeForSearch only admits word characters, apostrophes and spaces.
    const pattern = query.replace(/'/g, "['’`]").replace(/ /g, "[^\\w'’`]+");
    const re = new RegExp(pattern, "gi");
    let cursor = 0;
    for (const match of text.matchAll(re)) {
      const mark = document.createElement("mark");
      mark.textContent = match[0];
      const end = match.index + match[0].length;
      if (excerpt) {
        // Keep the match near the start even on a narrow phone.
        const lead = Math.min(12, Math.max(0, 20 - match[0].length));
        const start = Math.max(0, match.index - lead);
        const prefix = text.slice(start, match.index);
        node.append(start ? "…" + prefix.replace(/^\S*\s?/, "") : prefix, mark, text.slice(end, end + 100));
        return;
      }
      node.append(text.slice(cursor, match.index), mark);
      cursor = end;
    }
    node.append(text.slice(cursor));
  }

  function renderLyricSections(container, sections, query = "") {
    container.textContent = "";
    sections.forEach((sec) => {
      const wrap = document.createElement("div");
      const labelTxt = String(sec.label || "").trim();
      const isChorus = /chorus|refrain/i.test(labelTxt);
      wrap.className = isChorus ? "lyric-section is-chorus" : "lyric-section";

      if (labelTxt) {
        const lbl = document.createElement("div");
        lbl.className = "lyric-section-label";
        lbl.textContent = labelTxt;
        wrap.appendChild(lbl);
      }

      const p = document.createElement("p");
      p.className = "lyric-section-text";
      appendLyricText(p, sec.text || "", query);
      wrap.appendChild(p);
      container.appendChild(wrap);
    });
  }

  async function renderPublicDomainLyrics(hymn) {
    el.lyricsDetails.open = false;
    el.detailLyrics.textContent = "";
    el.lyricsGroup.classList.add("hidden");
    if (!hymn?.is_public_domain) return;
    const data = await loadPdLyrics();
    if (state.selectedId !== hymn.id) return;
    const sections = getLyricSections(hymn, data);
    if (!sections.length) return;
    renderLyricSections(el.detailLyrics, sections);
    el.lyricsCountBadge.textContent = "Tap to expand";
    el.lyricsGroup.classList.remove("hidden");
  }

  const bookRequests = new Map();
  // An explicit retry (including an "Also in" link) must bypass the copy
  // that just failed. Keep this separate from the currently visible errors.
  const booksToRefresh = new Set();
  const failedBooks = new Set();
  let bookSelection = 0;

  async function loadBook(bookId) {
    if (state.bookCache.has(bookId)) return state.bookCache.get(bookId);
    if (bookRequests.has(bookId)) return bookRequests.get(bookId);
    const meta = HYMNALS[bookId];
    if (!meta) throw new Error("Unknown hymnal");
    const options = booksToRefresh.has(bookId)
      ? { cache: "reload", headers: { "X-SongLeader-Refresh": "1" } }
      : { cache: "no-cache" };
    const request = fetch(meta.file, options).then(async (resp) => {
      if (!resp.ok) throw new Error(`HTTP ${resp.status} loading ${meta.file}`);
      const data = await resp.json();
      // Verify every ID before writing either map. Only PFTL has unprefixed IDs.
      const seen = new Set();
      if (!Array.isArray(data) || !data.length) throw new Error(`Empty or invalid ${meta.file}`);
      for (const row of data) {
        const number = row?.number_str;
        const expected = bookId === "pftl" ? number : `${bookId}:${number}`;
        if (typeof number !== "string" || !number.trim() || number.includes(":") ||
            row.id !== expected || seen.has(expected)) {
          throw new Error(`Invalid or mismatched hymn ID in ${meta.file}`);
        }
        seen.add(expected);
      }
      const book = prepareBookData(bookId, data);
      booksToRefresh.delete(bookId);
      if (resp.headers.get("X-SongLeader-Offline") === "unavailable") {
        showToast(`${meta.name} opened, but couldn't be saved offline. Free up storage and reopen the app.`, 6000);
      }
      return book;
    }).catch((err) => {
      booksToRefresh.add(bookId);
      throw err;
    }).finally(() => bookRequests.delete(bookId));
    bookRequests.set(bookId, request);
    return request;
  }

  function getReferencedExternalBookIds() {
    const needed = new Set();
    state.setlists.forEach((sl) => {
      (sl.items || []).forEach((it) => { if (it && it.type !== "element" && it.hymnId) needed.add(getBookIdFromHymnId(it.hymnId)); });
    });
    state.history.forEach((entry) => {
      needed.add(getBookIdFromHymnId(entry.hymnId));
    });
    return Array.from(needed).filter((id) => HYMNALS[id] && !state.bookCache.has(id));
  }

  function renderBookErrors(activeIds) {
    const banner = el.loadErrorBanner;
    banner.replaceChildren();
    banner.classList.toggle("hidden", !failedBooks.size);
    for (const id of failedBooks) {
      const p = document.createElement("p");
      p.className = "notice-title";
      p.textContent = activeIds.includes(id)
        ? `Couldn’t load ${HYMNALS[id].name}.`
        : `Saved songs from ${HYMNALS[id].name} are unavailable.`;
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "btn-secondary";
      retry.textContent = `Retry ${HYMNALS[id].code}`;
      retry.setAttribute("aria-label", `Retry ${HYMNALS[id].code}, ${HYMNALS[id].name}`);
      retry.addEventListener("click", () => syncActiveBooks(id));
      banner.append(p, retry);
    }
  }

  async function syncActiveBooks(retryId = null) {
    const selection = ++bookSelection;
    const activeIds = getActiveBookIds();
    const required = new Set([...activeIds, ...getReferencedExternalBookIds()]);
    if (retryId) failedBooks.delete(retryId);
    else failedBooks.clear();
    for (const id of failedBooks) {
      if (!required.has(id) || state.bookCache.has(id)) failedBooks.delete(id);
    }
    updateHymnalSettingsUI();
    rebuildLastSungMap();
    refreshTagSelectorsAndStats();

    function renderAvailableBooks() {
      if (selection !== bookSelection) return;
      state.hymns = HYMNAL_ORDER.filter(id => activeIds.includes(id))
        .flatMap(id => state.bookCache.get(id) || []);
      const selected = state.hymnMap.get(state.selectedId);
      if (selected) el.detailBookBadge.classList.toggle("hidden", !shouldShowBookBadgeForHymn(selected));
      renderBookErrors(activeIds);
      renderHymnList();
      renderSetlistsHome();
      if (state.activeSetlistId) renderSetlistEditor();
      renderHistoryTab();
      updateHymnNavButtons();
    }

    // Drop rows from deselected books immediately. Publish partial results while
    // waiting for slower editions, without rebuilding the list for every response.
    renderAvailableBooks();
    let frame;
    const missing = [...required].filter(id => !state.bookCache.has(id) && !failedBooks.has(id));
    if (!missing.length) return;
    await Promise.all(missing.map(async (id) => {
      try {
        await loadBook(id);
      } catch (err) {
        if (selection !== bookSelection) return;
        failedBooks.add(id);
        console.error(`Failed to load ${HYMNALS[id].name}:`, err);
      }
      if (selection !== bookSelection || frame) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        renderAvailableBooks();
      });
    }));
    if (frame) cancelAnimationFrame(frame);
    renderAvailableBooks();
  }

  function attachLongPressFavorite(rowEl, hymn) {
  let timer = null;
  let startX = 0;
  let startY = 0;
  let longPressed = false;

  const clearTimer = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  rowEl.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    longPressed = false;
    startX = e.clientX;
    startY = e.clientY;
    clearTimer();
    timer = setTimeout(() => {
      longPressed = true;
      timer = null;
      toggleFavorite(hymn.id); // your existing favorite toggle + save + re-render helper
      if (navigator.vibrate) navigator.vibrate(25);
      const nowFav = state.favorites.has(String(hymn.id));
      showToast(nowFav ? `Added #${hymn.number_str} to Favorites` : `Removed #${hymn.number_str} from Favorites`);
    }, 480);
  });

  rowEl.addEventListener("pointermove", (e) => {
    if (!timer) return;
    if (Math.abs(e.clientX - startX) > 8 || Math.abs(e.clientY - startY) > 8) {
      clearTimer();
    }
  });

  rowEl.addEventListener("pointerup", clearTimer);
  rowEl.addEventListener("pointercancel", clearTimer);

  // Capture-phase click blocker so releasing a long-press doesn't open the song
  rowEl.addEventListener("click", (e) => {
    if (longPressed) {
      e.preventDefault();
      e.stopImmediatePropagation();
      longPressed = false;
    }
  }, true);
}

  // =========================================================================
  // Filtering & Ranked Instant Search
  // =========================================================================
  function matchesTopicCategory(hymn, catKey) {
    if (!catKey || catKey === "all") return true;
    const cfg = QUICK_CATEGORIES[catKey];
    if (!cfg) return true;
    return cfg.topics.some((t) => hymn._topicSet.has(t));
  }

  function normalizeHymnQuery(query) {
    return query.trim().replace(/^#\s*(?=\d)/, "");
  }

  function scoreHymnMatch(h, queryStr) {
    const rawQ = normalizeHymnQuery(queryStr).toLowerCase();
    const q = normalizeForSearch(rawQ);
    if (!q && !rawQ) return 1;
    const isNumericQuery = /^\d+$/.test(rawQ);
    const songTags = state.customTags[h.id] || [];
    const customTagsNorm = songTags.length ? normalizeForSearch(songTags.join(" ")) : "";
    const noteNorm = state.notes[h.id] ? normalizeForSearch(state.notes[h.id]) : "";

    if (h._numStr === rawQ) return 1000;
    if (isNumericQuery && h._numStr.startsWith(rawQ)) return 800;
    if (isNumericQuery && h._numStr.includes(rawQ)) return 600;
    if (h._titleNorm.startsWith(q) || h._altNorm.startsWith(q)) return 500;
    if (h._titleNorm.includes(q) || h._altNorm.includes(q)) return 400;
    if (h._firstLineNorm.includes(q)) return 300;
    if (customTagsNorm.includes(q)) return 250;
    if (h._metaNorm.includes(q) || noteNorm.includes(q)) return 200;
    return 0;
  }

  function getFilteredHymns(lyricQuery) {
    const hasQuery = Boolean(state.searchQuery.trim());
    const matches = [];
    let available = 0;
    let total = 0;

    for (const h of state.hymns) {
      if (isMultiBookActive() && state.activeBookFilter !== "all" && h.bookId !== state.activeBookFilter) continue;
      if (!state.showSupplement && isSupplement(h)) continue;
      if (state.hideDontSing && state.dontSing[h.id]) continue;
      if (state.onlyFavorites && !state.favorites.has(h.id)) continue;
      if (state.onlyWithScans && !h.has_scan) continue;
      if (!matchesTopicCategory(h, state.topicCategory)) continue;

      const songTags = state.customTags[h.id] || [];
      if (state.activeCustomTag && !songTags.includes(state.activeCustomTag)) continue;
      if (state.activeTopicBrowse && !h.topics.includes(state.activeTopicBrowse)) continue;
      if (state.activeBibleBook) {
        const hasBook = h.scriptures.some((s) => extractBibleBook(s).toLowerCase() === state.activeBibleBook.toLowerCase());
        if (!hasBook) continue;
      }
      if (state.activeRotationFilter) {
        const lastDate = state.lastSungMap.get(h.id);
        if (state.activeRotationFilter === "never") {
          if (lastDate) continue;
        } else if (state.activeRotationFilter === "due90") {
          if (lastDate && daysSinceISO(lastDate) < 90) continue;
        } else if (state.activeRotationFilter === "due60") {
          if (lastDate && daysSinceISO(lastDate) < 60) continue;
        }
      }

      if (state.lyricsSearch) {
        total++;
        const sections = searchableLyrics(h);
        if (!sections.length) continue;
        available++;
        const lyric = lyricQuery && sections.find(s => s.normalized.includes(lyricQuery));
        if (!lyricQuery || lyric) matches.push({ hymn: h, lyric });
        continue;
      }

      if (!hasQuery) {
        matches.push({ hymn: h, score: 0 });
        continue;
      }

      const score = scoreHymnMatch(h, state.searchQuery);
      if (score > 0) matches.push({ hymn: h, score });
    }

    if (hasQuery && !state.lyricsSearch) {
      matches.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return (a.hymn.number ?? 999999) - (b.hymn.number ?? 999999);
      });
    }

    return { matches, available, total };
  }

  const normalPlaceholder = el.searchInput.placeholder;
  const normalSearchLabel = el.searchInput.getAttribute("aria-label");

  async function setLyricsSearch(active) {
    clearLyricsRoute();
    state.lyricsSearch = active;
    el.lyricsSearchBtn.setAttribute("aria-pressed", String(active));
    el.searchInput.placeholder = active ? "Words from a song…" : normalPlaceholder;
    el.searchInput.setAttribute("aria-label", active ? "Search available lyrics" : normalSearchLabel);
    el.hymnList.scrollTop = 0;
    if (!state.searchQuery) el.searchInput.focus();
    if (active && !pdLyricsCache) {
      const loading = loadPdLyrics();
      renderHymnList();
      await loading;
      if (!state.lyricsSearch) return;
    }
    renderHymnList();
  }

  function showSearchMessage(title, hint, action = "") {
    el.emptyState.querySelector(".empty-title").textContent = title;
    el.emptyState.querySelector(".empty-subtitle").textContent = hint;
    el.searchAlternativeBtn.textContent = action;
    el.searchAlternativeBtn.classList.toggle("hidden", !action);
    el.emptyState.classList.remove("hidden");
  }

  function renderHymnList() {
    const scope = state.activeBookFilter === "all" ? getActiveBookIds() : [state.activeBookFilter];
    if (!scope.some(id => state.bookCache.has(id))) {
      el.hymnList.textContent = "";
      el.emptyState.classList.add("hidden");
      el.resultsSummary.textContent = scope.every(id => failedBooks.has(id))
        ? "Hymnal unavailable" : "Loading hymnal…";
      return;
    }
    if (state.lyricsSearch && !pdLyricsCache) {
      el.hymnList.textContent = "";
      el.emptyState.classList.add("hidden");
      el.resultsSummary.textContent = pdLyricsPromise ? "Loading lyrics…" : "Lyrics unavailable";
      if (!pdLyricsPromise) {
        showSearchMessage("Couldn’t load lyrics", "Check your connection or turn off Lyrics to search the hymnal.", "Retry");
      }
      return;
    }
    const lyricQuery = state.lyricsSearch ? normalizeForSearch(state.searchQuery) : "";
    const { matches: list, available, total } = getFilteredHymns(lyricQuery);
    const parts = [];

    if (isMultiBookActive() && state.activeBookFilter !== "all") {
      parts.push(HYMNALS[state.activeBookFilter].code);
    }
    if (state.topicCategory !== "all") parts.push(QUICK_CATEGORIES[state.topicCategory].label);
    if (state.onlyFavorites) parts.push("Favorites");
    if (state.onlyWithScans) parts.push("With Scans");
    if (state.activeCustomTag) parts.push(`Tag: ${state.activeCustomTag}`);
    if (state.activeTopicBrowse) parts.push(`Topic: ${state.activeTopicBrowse}`);
    if (state.activeBibleBook) parts.push(`Bible: ${state.activeBibleBook}`);
    if (state.activeRotationFilter === "due90") parts.push("Due 90d+");
    else if (state.activeRotationFilter === "due60") parts.push("Due 60d+");
    else if (state.activeRotationFilter === "never") parts.push("Never Sung");

    if (state.lyricsSearch) {
      el.resultsSummary.textContent = lyricQuery
        ? `${list.length} match${list.length === 1 ? "" : "es"} · ${available} song${available === 1 ? "" : "s"} with lyrics`
        : `Lyrics available for ${available} of ${total} song${total === 1 ? "" : "s"}`;
    } else if (state.searchQuery.trim()) {
      const scopeSuffix = parts.length ? ` in ${parts.join(" · ")}` : "";
      el.resultsSummary.textContent = `${list.length} match${list.length === 1 ? "" : "es"} for "${state.searchQuery.trim()}"${scopeSuffix}`;
    } else if (parts.length) {
      el.resultsSummary.textContent = `Showing ${list.length} songs · ${parts.join(" · ")}`;
    } else if (isMultiBookActive()) {
      const codes = scope.filter(id => state.bookCache.has(id)).map(id => HYMNALS[id].code).join(", ");
      el.resultsSummary.textContent = `Showing ${list.length} songs (${codes})`;
    } else if (scope[0] === "pftl") {
      const rangeLabel = state.showSupplement ? "1–990" : "1–900";
      el.resultsSummary.textContent = `Showing ${list.length} songs (${rangeLabel})`;
    } else {
      el.resultsSummary.textContent = `Showing ${list.length} songs`;
    }

    el.hymnList.innerHTML = "";

    if (list.length === 0) {
      if (state.lyricsSearch) {
        showSearchMessage("No matching lyrics", "Only songs with available lyrics are searched. Try a shorter phrase or clear a filter.", "Try regular search");
      } else {
        showSearchMessage("No matching hymns", "Try clearing a filter or searching by hymn number, alternate title, or first line.",
          state.searchQuery.trim() ? "Search lyrics" : "");
      }
      return;
    }
    el.emptyState.classList.add("hidden");

    const frag = document.createDocumentFragment();
    for (const { hymn: h, lyric } of list) {
      const isFav = state.favorites.has(h.id);
      const dsEntry = state.dontSing[h.id];
      const songTags = state.customTags[h.id] || [];
      const lastDate = state.lastSungMap.get(h.id);
      const recency = lastDate ? formatRecency(lastDate) : null;

      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hymn-row";
      btn.dataset.id = h.id;

      attachLongPressFavorite(btn, h);

      if (isSupplement(h)) btn.classList.add("is-supplement");
      if (dsEntry) btn.classList.add("is-dontsing");
      if (h.id === (lyricsRoute?.id || state.selectedId)) btn.classList.add("selected");

      const numCol = document.createElement("div");
      numCol.className = "hymn-num-col";

      const numWrap = document.createElement("span");
      numWrap.className = "hymn-num-wrap";

      if (dsEntry) {
        const dsIcon = document.createElement("span");
        dsIcon.className = "dontsing-icon-inline";
        dsIcon.textContent = "⊘";
        dsIcon.title = "Marked Don't Sing";
        numWrap.appendChild(dsIcon);
      }

      const numSpan = document.createElement("span");
      numSpan.className = "hymn-num";
      numSpan.textContent = h.number_str;
      numWrap.appendChild(numSpan);
      numCol.appendChild(numWrap);

      if (isMultiBookActive()) {
        const bBadge = document.createElement("span");
        bBadge.className = "book-badge";
        bBadge.textContent = h.bookCode;
        numCol.appendChild(bBadge);
      }

      const infoDiv = document.createElement("div");
      infoDiv.className = "hymn-info";

      const titleLine = document.createElement("div");
      titleLine.className = "hymn-title-line";
      titleLine.textContent = h.title;

      if (h.alt_titles.length > 0) {
        const altSpan = document.createElement("span");
        altSpan.className = "hymn-alt";
        altSpan.textContent = ` (${h.alt_titles.join("; ")})`;
        titleLine.appendChild(altSpan);
      }

      infoDiv.appendChild(titleLine);

      if (dsEntry && dsEntry.reason) {
        const reasonLine = document.createElement("div");
        reasonLine.className = "hymn-dontsing-reason";
        reasonLine.textContent = `Don't sing: ${dsEntry.reason}`;
        infoDiv.appendChild(reasonLine);
      }
      if (lyric || !dsEntry?.reason) {
        const subLine = document.createElement("div");
        subLine.className = "hymn-sub-line";
        if (lyric) {
          subLine.classList.add("lyric-excerpt");
          const cue = String(lyric.label || "").replace(/^Verse /i, "v. ");
          if (cue) subLine.append(cue + " · ");
          appendLyricText(subLine, lyric.text, lyricQuery, true);
        } else {
          subLine.textContent = h.first_line;
        }
        infoDiv.appendChild(subLine);
      }

      if (songTags.length > 0) {
        const tagsWrap = document.createElement("div");
        tagsWrap.className = "hymn-custom-tags-mini";
        songTags.slice(0, 3).forEach((t) => {
          const mt = document.createElement("span");
          mt.className = "mini-tag";
          mt.textContent = t;
          tagsWrap.appendChild(mt);
        });
        infoDiv.appendChild(tagsWrap);
      }

      const rightDiv = document.createElement("div");
      rightDiv.className = "hymn-right";

      const rightTop = document.createElement("div");
      rightTop.className = "hymn-right-top";

      if (isFav) {
        const star = document.createElement("span");
        star.className = "fav-star-badge";
        star.textContent = "★";
        star.title = "Favorite";
        rightTop.appendChild(star);
      }

      const keyTag = document.createElement("span");
      keyTag.className = "key-tag";
      keyTag.textContent = formatKeyBadge(getSongBaseKey(h));
      rightTop.appendChild(keyTag);

      rightDiv.appendChild(rightTop);

      if (recency) {
        const recSpan = document.createElement("span");
        recSpan.className = "hymn-recency" + (recency.recent ? " is-recent" : "");
        recSpan.textContent = recency.text;
        rightDiv.appendChild(recSpan);
      }

      if (isSupplement(h)) {
        const suppTag = document.createElement("span");
        suppTag.className = "supp-tag";
        suppTag.textContent = "900+";
        rightDiv.appendChild(suppTag);
      }

      if (!h.has_scan && (isMultiBookActive() || bookHasAnyScans(h.bookId))) {
        const noScan = document.createElement("span");
        noScan.className = "no-scan-dot";
        noScan.textContent = "No scan";
        rightDiv.appendChild(noScan);
      }

      btn.appendChild(numCol);
      btn.appendChild(infoDiv);
      btn.appendChild(rightDiv);
      li.appendChild(btn);
      frag.appendChild(li);
    }

    el.hymnList.appendChild(frag);
  }

  // =========================================================================
  // Worship Setlists (Stage 4)
  // =========================================================================
  function saveSetlists() {
    saveJSON(STORAGE_KEYS.SETLISTS, state.setlists);
    refreshTagSelectorsAndStats();
    notifyCloudDataChanged();
  }

  function getSetlistById(id) {
    return state.setlists.find((s) => s.id === id) || null;
  }

  function createSetlist(name = "Sunday AM", date = getNextSundayISO()) {
    const sl = {
      id: makeId("sl"),
      name: name.trim() || "Worship Service",
      date: date || getTodayISO(),
      notes: "",
      items: [], // [{ hymnId, slot }]
      loggedAt: null,
    };
    state.setlists.unshift(sl);
    saveSetlists();
    return sl;
  }

  function confirmSpecialSongForSetlist(hymn) {
    if (isSupplement(hymn)) {
      const ok = window.confirm(
        `#${hymn.number_str} "${hymn.title}" is in the 901+ Expanded Supplement and is NOT in our church's 1–900 hymnal.

Add it to this songlist anyway?`
      );
      if (!ok) return false;
    }
    const ds = state.dontSing[hymn.id];
    if (ds) {
      const reasonTxt = ds.reason ? ` (${ds.reason})` : "";
      const ok = window.confirm(
        `#${hymn.number_str} "${hymn.title}" is marked "Don't Sing"${reasonTxt}.

Add it to this songlist anyway?`
      );
      if (!ok) return false;
    }
    return true;
  }

  function addHymnToSetlist(setlistId, hymnId, slot = "Opening") {
    const sl = getSetlistById(setlistId);
    const hymn = state.hymnMap.get(String(hymnId));
    if (!sl || !hymn) return false;
    if (!confirmSpecialSongForSetlist(hymn)) return false;

    sl.items.push({ hymnId: hymn.id, slot });
    saveSetlists();
    renderSetlistsHome();
    if (state.activeSetlistId === sl.id) {
      renderSetlistEditor();
    }
    if (state.runner?.setlistId === sl.id) updateRunnerBar();
    return true;
  }

  // The service worker reads the same cache when a scan is opened after a restart.
  const SHEET_MUSIC_CACHE = "songleader-sheets-v1";
  let offlineReportKey = "";

  function highResPages(hymn) {
    return hymn?.has_scan ? hymn.scan_urls.map((url) => url.replace("/low/", "/high/")) : [];
  }

  function isHymnHighResCached(hymn) {
    const pages = highResPages(hymn);
    return pages.length > 0 && pages.every((url) => state.cachedHighResUrls.has(url));
  }

  function offlineSongs(sl) {
    return sl.items.filter((it) => !isWorshipElementItem(it)).map((it) => {
      const hymn = state.hymnMap.get(String(it.hymnId));
      const name = hymn ? `${shouldShowBookBadgeForHymn(hymn) ? hymn.bookCode + " " : ""}#${hymn.number_str} ${hymn.title}` : `Song ${it.hymnId}`;
      return { name, pages: highResPages(hymn) };
    });
  }

  function updatePrecacheButtonUI(sl) {
    const songs = sl ? offlineSongs(sl) : [];
    const sameReport = sl && offlineReportKey === JSON.stringify([sl.id, songs]);
    el.offlineReport.classList.toggle("hidden", !sameReport);
    el.precacheHighResBtn.disabled = state.isPrecaching || !songs.length;
    if (!state.isPrecaching) el.precacheHighResBtn.textContent = "Prepare for Offline";
  }

  // Opaque cross-origin responses don't expose HTTP status. Decode a fresh
  // image URL served ONLY from Cache Storage, never from the network.
  function verifyStoredPage(url) {
    return new Promise((resolve) => {
      const probe = new URL(url, document.baseURI);
      probe.searchParams.set("__sl_verify", String(Math.random()));
      const img = new Image();
      const finish = (ok) => {
        clearTimeout(timer);
        img.onload = img.onerror = null;
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false), 15000);
      img.onload = () => finish(img.naturalWidth > 0);
      img.onerror = () => finish(false);
      img.src = probe.href;
    });
  }

  async function preparePage(cache, url) {
    if (await cache.match(url) && await verifyStoredPage(url)) return true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);
    try {
      const response = await fetch(url, {
        mode: "no-cors", credentials: "omit", cache: "reload", signal: controller.signal,
      });
      if (!response.ok && response.type !== "opaque") return false;
      await cache.put(url, response);
      if (await cache.match(url) && await verifyStoredPage(url)) return true;
      // Discard even an opaque 404 so a later online retry can repair it.
      await cache.delete(url);
      return false;
    } finally {
      clearTimeout(timeout);
    }
  }

  async function precacheSetlistHighRes(setlistId) {
    const sl = getSetlistById(setlistId);
    if (!sl || state.isPrecaching) return;
    const songs = offlineSongs(sl);
    const urls = [...new Set(songs.flatMap((song) => song.pages))];
    const verified = new Set();
    state.isPrecaching = true;
    offlineReportKey = "";
    updatePrecacheButtonUI(sl);
    let completed = 0;
    const progress = () => {
      el.precacheHighResBtn.textContent = `Checking ${completed}/${urls.length}…`;
    };
    progress();
    let advice = "";
    try {
      if (urls.length) {
        if (!navigator.serviceWorker?.controller || !window.caches) throw new Error("Storage unavailable");
        const cache = await caches.open(SHEET_MUSIC_CACHE);
        // Bound concurrent requests and image decoding on phones.
        const pending = urls.slice();
        const worker = async () => {
          while (pending.length) {
            const url = pending.shift();
            try {
              if (await preparePage(cache, url)) verified.add(url);
            } catch (_) {
              // A failed page or storage quota must not stop the remaining songs.
            }
            completed++;
            progress();
          }
        };
        await Promise.all([worker(), worker(), worker()]);
        if (verified.size !== urls.length) {
          advice = "Some pages could not be verified. Check storage and try again online, or bring the hymnal.";
        }
      } else {
        advice = "No scans are available for these songs. Bring the hymnal.";
      }
    } catch (_) {
      advice = "Offline storage is unavailable. Reopen the app online and try again, or bring the hymnal.";
    } finally {
      state.isPrecaching = false;
    }

    urls.forEach((url) => {
      if (verified.has(url)) state.cachedHighResUrls.add(url);
      else state.cachedHighResUrls.delete(url);
    });
    let saved = 0;
    el.offlineSongs.innerHTML = "";
    for (const { name, pages } of songs) {
      const count = pages.filter((url) => verified.has(url)).length;
      const complete = pages.length && count === pages.length;
      if (complete) saved++;
      const row = document.createElement("li");
      const status = document.createElement("strong");
      status.textContent = complete ? "✓ Download verified"
        : !pages.length ? "Use hymnal · No scan" : `Use hymnal · ${count}/${pages.length} pages verified`;
      row.append(name, status);
      el.offlineSongs.appendChild(row);
    }
    offlineReportKey = JSON.stringify([sl.id, songs]);
    const remaining = songs.length - saved;
    el.offlineSummary.textContent = `${saved} verified · ${remaining} ${remaining === 1 ? "needs" : "need"} a hymnal`;
    el.offlineAdvice.textContent = advice;
    el.offlineAdvice.classList.toggle("hidden", !advice);
    el.offlineReport.open = true;
    updatePrecacheButtonUI(getSetlistById(state.activeSetlistId));
    if (!el.offlineReport.classList.contains("hidden") && !state.runner && state.activeTab === "setlists") {
      el.offlineSummary.scrollIntoView({ block: "nearest" });
    }
  }

  function isWorshipElementItem(it) {
    return Boolean(it && it.type === "element");
  }

  function getAvailableSongRoles(includeCurrent) {
    const visibleDefaults = SERVICE_SLOTS.filter((r) => !state.hiddenDefaultRoles.includes(r));
    // A saved custom role such as Baptism may now be a built-in role.
    const custom = state.customSongRoles.filter((name) =>
      !SERVICE_SLOTS.some((role) => role.toLowerCase() === name.trim().toLowerCase())
    );
    const list = [...visibleDefaults, ...custom];
    if (list.length === 0) list.push("Other");
    if (includeCurrent && !list.some((role) => role.toLowerCase() === includeCurrent.toLowerCase())) {
      list.push(includeCurrent);
    }
    return list;
  }

  function populateSlotSelect(selectEl, selectedValue) {
    if (!selectEl) return;
    const prev = String(selectedValue ?? selectEl.value).toLowerCase();
    const roles = getAvailableSongRoles(selectedValue !== undefined ? selectedValue : null);
    selectEl.innerHTML = "";
    roles.forEach((roleName) => {
      const opt = document.createElement("option");
      opt.value = roleName;
      opt.textContent = roleName;
      if (prev === roleName.toLowerCase()) opt.selected = true;
      selectEl.appendChild(opt);
    });
    if (!roles.includes(selectEl.value) && roles.length > 0) {
      selectEl.value = roles[0];
    }
  }

  function syncRoleDropdowns() {
    populateSlotSelect(el.targetSlotSelect);
    populateSlotSelect(el.pickerSlotSelect);
  }

  function syncSetlistFooterElementsUI() {
    // Preserve the separate buttons for people who enabled worship elements.
    el.addSongToSetlistBtn.textContent = state.worshipElementsEnabled ? "+ Add Song" : "+ Add ▾";
    el.addSongToSetlistBtn.setAttribute("aria-label", state.worshipElementsEnabled ? "Add song" : "Add song or worship element");
    if (el.addElementToSetlistBtn) {
      el.addElementToSetlistBtn.classList.toggle("hidden", !state.worshipElementsEnabled);
    }
    if (el.setlistFooterActions) {
      el.setlistFooterActions.classList.toggle("has-elements", state.worshipElementsEnabled);
    }
  }

  function saveSetlistSettings() {
    libraryStorage.setItem(STORAGE_KEYS.WORSHIP_ELEMENTS_ENABLED, String(state.worshipElementsEnabled));
    saveJSON(STORAGE_KEYS.CUSTOM_SONG_ROLES, state.customSongRoles);
    saveJSON(STORAGE_KEYS.HIDDEN_DEFAULT_ROLES, state.hiddenDefaultRoles);
    syncRoleDropdowns();
    syncSetlistFooterElementsUI();
    if (state.activeSetlistId) renderSetlistEditor();
    notifyCloudDataChanged();
  }

  function openSetlistSettings() {
    state.setlistSettingsOpen = true;
    state.editingCustomRoleIndex = -1;
    el.setlistsHome.classList.add("hidden");
    el.setlistEditor.classList.add("hidden");
    if (el.setlistSettings) el.setlistSettings.classList.remove("hidden");
    if (el.customRoleError) el.customRoleError.classList.add("hidden");
    renderSetlistSettings();
  }

  function closeSetlistSettings() {
    state.setlistSettingsOpen = false;
    state.editingCustomRoleIndex = -1;
    if (el.setlistSettings) el.setlistSettings.classList.add("hidden");
    el.setlistsHome.classList.remove("hidden");
    renderSetlistsHome();
  }

  function showCustomRoleError(msg) {
    if (!el.customRoleError) return;
    if (!msg) {
      el.customRoleError.textContent = "";
      el.customRoleError.classList.add("hidden");
    } else {
      el.customRoleError.textContent = msg;
      el.customRoleError.classList.remove("hidden");
    }
  }

  function validateCustomRoleName(raw, ignoreIndex = -1) {
    const clean = String(raw || "").trim().replace(/\s+/g, " ");
    if (!clean) return { ok: false, error: "Please enter a role name." };
    const lower = clean.toLowerCase();
    if (SERVICE_SLOTS.some((r) => r.toLowerCase() === lower)) {
      return { ok: false, error: `"${clean}" is already a built-in role.` };
    }
    if (state.customSongRoles.some((r, idx) => idx !== ignoreIndex && r.toLowerCase() === lower)) {
      return { ok: false, error: `"${clean}" already exists.` };
    }
    return { ok: true, value: clean };
  }

  function renderSetlistSettings() {
    if (!el.setlistSettings) return;
    if (el.enableWorshipElementsToggle) {
      el.enableWorshipElementsToggle.checked = state.worshipElementsEnabled;
    }

    // Custom Song Roles
    const count = state.customSongRoles.length;
    if (el.customRolesCount) {
      el.customRolesCount.textContent = `${count} / ${MAX_CUSTOM_ROLES}`;
    }
    const atLimit = count >= MAX_CUSTOM_ROLES;
    if (el.newCustomRoleInput) {
      el.newCustomRoleInput.disabled = atLimit;
      el.newCustomRoleInput.placeholder = atLimit
        ? "Maximum 6 custom roles reached"
        : "New role (e.g. Song 4, Devotional)";
    }
    if (el.addCustomRoleBtn) el.addCustomRoleBtn.disabled = atLimit;

    if (el.customRolesList) {
      el.customRolesList.innerHTML = "";
      state.customSongRoles.forEach((roleName, idx) => {
        const li = document.createElement("li");
        li.className = "custom-role-item";

        if (state.editingCustomRoleIndex === idx) {
          const input = document.createElement("input");
          input.type = "text";
          input.className = "custom-role-edit-input";
          input.maxLength = 32;
          input.value = roleName;

          const actions = document.createElement("div");
          actions.className = "custom-role-actions";

          const commitEdit = () => {
            const check = validateCustomRoleName(input.value, idx);
            if (!check.ok) {
              showCustomRoleError(check.error);
              input.focus();
              return;
            }
            const oldName = state.customSongRoles[idx];
            state.customSongRoles[idx] = check.value;
            if (oldName !== check.value) {
              let touched = false;
              state.setlists.forEach((sl) => {
                (sl.items || []).forEach((it) => {
                  if (!isWorshipElementItem(it) && it.slot === oldName) {
                    it.slot = check.value;
                    touched = true;
                  }
                });
              });
              if (touched) saveSetlists();
            }
            state.editingCustomRoleIndex = -1;
            showCustomRoleError("");
            saveSetlistSettings();
            renderSetlistSettings();
          };

          const saveBtn = document.createElement("button");
          saveBtn.type = "button";
          saveBtn.className = "btn-role-action is-save";
          saveBtn.textContent = "Save";
          saveBtn.addEventListener("click", commitEdit);

          const cancelBtn = document.createElement("button");
          cancelBtn.type = "button";
          cancelBtn.className = "btn-role-action";
          cancelBtn.textContent = "Cancel";
          cancelBtn.addEventListener("click", () => {
            state.editingCustomRoleIndex = -1;
            showCustomRoleError("");
            renderSetlistSettings();
          });

          input.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitEdit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              state.editingCustomRoleIndex = -1;
              showCustomRoleError("");
              renderSetlistSettings();
            }
          });

          actions.appendChild(saveBtn);
          actions.appendChild(cancelBtn);
          li.appendChild(input);
          li.appendChild(actions);
          setTimeout(() => {
            input.focus();
            input.select();
          }, 20);
        } else {
          const nameSpan = document.createElement("span");
          nameSpan.className = "custom-role-name";
          nameSpan.textContent = roleName;

          const actions = document.createElement("div");
          actions.className = "custom-role-actions";

          const editBtn = document.createElement("button");
          editBtn.type = "button";
          editBtn.className = "btn-role-action";
          editBtn.textContent = "Edit";
          editBtn.addEventListener("click", () => {
            state.editingCustomRoleIndex = idx;
            showCustomRoleError("");
            renderSetlistSettings();
          });

          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "btn-role-action is-delete";
          delBtn.textContent = "×";
          delBtn.title = `Delete "${roleName}"`;
          delBtn.addEventListener("click", () => {
            state.customSongRoles.splice(idx, 1);
            if (state.editingCustomRoleIndex === idx) state.editingCustomRoleIndex = -1;
            showCustomRoleError("");
            saveSetlistSettings();
            renderSetlistSettings();
          });

          actions.appendChild(editBtn);
          actions.appendChild(delBtn);
          li.appendChild(nameSpan);
          li.appendChild(actions);
        }

        el.customRolesList.appendChild(li);
      });
    }

    // Hide Default Song Roles
    if (el.defaultRolesToggleList) {
      el.defaultRolesToggleList.innerHTML = "";
      SERVICE_SLOTS.forEach((roleName) => {
        const isHidden = state.hiddenDefaultRoles.includes(roleName);
        const row = document.createElement("label");
        row.className = "default-role-row" + (isHidden ? " is-hidden-role" : "");

        const left = document.createElement("span");
        left.className = "default-role-left";

        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "toggle-checkbox";
        cb.checked = isHidden;
        cb.addEventListener("change", () => {
          if (cb.checked) {
            if (!state.hiddenDefaultRoles.includes(roleName)) {
              state.hiddenDefaultRoles.push(roleName);
            }
          } else {
            state.hiddenDefaultRoles = state.hiddenDefaultRoles.filter((r) => r !== roleName);
          }
          saveSetlistSettings();
          renderSetlistSettings();
        });

        const lbl = document.createElement("span");
        lbl.className = "default-role-label";
        lbl.textContent = roleName;

        left.appendChild(cb);
        left.appendChild(lbl);
        row.appendChild(left);

        if (isHidden) {
          const status = document.createElement("span");
          status.className = "default-role-status";
          status.textContent = "Hidden";
          row.appendChild(status);
        }

        el.defaultRolesToggleList.appendChild(row);
      });
    }
  }

  function addElementToSetlist(setlistId, elementName) {
    const sl = getSetlistById(setlistId);
    if (!sl) return false;
    sl.items.push({ type: "element", element: elementName || "Other", cue: "" });
    saveSetlists();
    renderSetlistsHome();
    if (state.activeSetlistId === sl.id) {
      renderSetlistEditor();
    }
    if (state.runner?.setlistId === sl.id) updateRunnerBar();
    return true;
  }

  function setElementListExpanded(expanded) {
    el.toggleElementsBtn.setAttribute("aria-expanded", String(expanded));
    el.elementPickerList.classList.toggle("hidden", !expanded);
    el.elementPickerList.scrollTop = 0;
  }

  function openElementPickerModal() {
    if (!el.elementPickerModal || !el.elementPickerList) return;
    el.elementPickerTitle.textContent = state.worshipElementsEnabled ? "Add Worship Element" : "Add to Songlist";
    el.pickSongFromAddBtn.classList.toggle("hidden", state.worshipElementsEnabled);
    el.toggleElementsBtn.classList.toggle("hidden", state.worshipElementsEnabled);
    // Only the dedicated Add Element shortcut opens directly to the list.
    setElementListExpanded(state.worshipElementsEnabled);
    el.elementPickerList.innerHTML = "";
    WORSHIP_ELEMENTS.forEach((elemName) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "element-picker-row";

      const title = document.createElement("span");
      title.textContent = elemName;

      const badge = document.createElement("span");
      badge.className = "element-picker-badge";
      badge.textContent = "Element";

      btn.appendChild(title);
      btn.appendChild(badge);
      btn.addEventListener("click", () => {
        if (state.activeSetlistId) {
          addElementToSetlist(state.activeSetlistId, elemName);
        }
        closeElementPickerModal();
      });

      li.appendChild(btn);
      el.elementPickerList.appendChild(li);
    });
    el.elementPickerModal.classList.remove("hidden");
    const first = state.worshipElementsEnabled ? el.elementPickerList.querySelector("button") : el.pickSongFromAddBtn;
    first?.focus();
  }

  function closeElementPickerModal() {
    el.elementPickerModal.classList.add("hidden");
    const trigger = state.worshipElementsEnabled ? el.addElementToSetlistBtn : el.addSongToSetlistBtn;
    trigger.focus();
  }

  // =========================================================================
  // Quick Build Songlist Generator
  // =========================================================================
  const QB_ROLE_RULES = {
    lordsSupper: {
      weight: 1000,
      topics: [
        "lord's supper:remembrance",
        "lord's supper:observance",
        "lord's supper",
        "jesus:death",
        "jesus:blood",
        "cross",
        "gethsemane",
        "sacrifice",
      ],
    },
    invitation: {
      weight: 120,
      topics: [
        "invitation",
        "gospel",
        "salvation",
        "forgiveness",
        "confession of sin",
        "jesus:savior",
        "christians:commitment",
      ],
    },
    opening: {
      weight: 45,
      topics: [
        "praise:god, the father",
        "praise:jesus christ",
        "worship",
        "christians:joy",
        "christians:thanksgiving",
      ],
    },
    offering: {
      weight: 45,
      topics: [
        "christians:thanksgiving",
        "christians:work & service",
        "benevolence",
        "stewardship",
      ],
    },
    closing: {
      weight: 45,
      topics: [
        "closing hymns",
        "heaven:eternal home",
        "unity & peace",
        "refuge & rest",
      ],
    },
  };

  function classifyQuickBuildRole(slotName) {
    const low = String(slotName || "").toLowerCase();
    if (low.includes("supper") || low.includes("communion")) return "lordsSupper";
    if (low.includes("invit")) return "invitation";
    if (low.includes("open")) return "opening";
    if (low.includes("offer") || low.includes("giving")) return "offering";
    if (low.includes("clos")) return "closing";
    if (low.includes("sermon") || low.includes("lesson")) return "beforeSermon";
    return "general";
  }

  function getHymnDedupKeys(hymn) {
    const keys = new Set([String(hymn.id)]);
    if (Array.isArray(hymn.also_in)) {
      hymn.also_in.forEach((ref) => {
        if (ref && ref.id) keys.add(String(ref.id));
      });
    }
    return keys;
  }

  function isHymnUsedInSet(hymn, usedKeys) {
    for (const k of getHymnDedupKeys(hymn)) {
      if (usedKeys.has(k)) return true;
    }
    return false;
  }

  function markHymnUsedInSet(hymn, usedKeys) {
    for (const k of getHymnDedupKeys(hymn)) {
      usedKeys.add(k);
    }
  }

  function parseQuickBuildKeywords(raw) {
    return String(raw || "")
      .split(",")
      .map((k) => normalizeForSearch(k))
      .filter(Boolean)
      .slice(0, 3);
  }

  function getPdLyricsTextForHymn(hymn, lyricsData) {
    return normalizeForSearch(getLyricSections(hymn, lyricsData).map(s => s.text || "").join(" "));
  }

  function scoreHymnForSlot(hymn, slotName, sermonTopicNorm, keywords, lyricsData) {
    let score = Math.random() * 10; // light tie-breaker
    const roleKind = classifyQuickBuildRole(slotName);

    // 1. Role-to-Topic weighting
    const roleCfg = QB_ROLE_RULES[roleKind];
    if (roleCfg) {
      const matchesRole = roleCfg.topics.some((t) => hymn._topicSet.has(t));
      if (matchesRole) {
        score += roleCfg.weight;
      }
    }

    // 2. Sermon topic match
    if (sermonTopicNorm && hymn._topicSet.has(sermonTopicNorm)) {
      score += (roleKind === "beforeSermon" || roleKind === "general") ? 60 : 25;
    }

    // 3. Up to 3 keywords (title/first line, topics/scriptures, PD lyrics)
    if (keywords.length > 0) {
      let lyricsNorm = null;
      keywords.forEach((kw) => {
        if (hymn._titleNorm.includes(kw) || hymn._altNorm.includes(kw) || hymn._firstLineNorm.includes(kw)) {
          score += 35;
        } else if (hymn._metaNorm.includes(kw)) {
          score += 25;
        } else {
          if (lyricsNorm === null) lyricsNorm = getPdLyricsTextForHymn(hymn, lyricsData);
          if (lyricsNorm && lyricsNorm.includes(kw)) score += 15;
        }
      });
    }

    // 4. 30-day recency boost
    const lastDate = state.lastSungMap.get(hymn.id);
    if (!lastDate || daysSinceISO(lastDate) > 30) {
      score += 30;
    }

    return score;
  }

  function populateQuickBuildTopics() {
    if (!el.qbTopicSelect) return;
    const prev = el.qbTopicSelect.value;
    const topicSet = new Set();
    getBrowsableHymns().forEach((h) => {
      h.topics.forEach((t) => topicSet.add(t));
    });
    const sorted = Array.from(topicSet).sort((a, b) => a.localeCompare(b));
    el.qbTopicSelect.innerHTML = '<option value="">— Any Topic —</option>';
    sorted.forEach((t) => {
      const opt = document.createElement("option");
      opt.value = t;
      opt.textContent = t;
      el.qbTopicSelect.appendChild(opt);
    });
    if (prev && topicSet.has(prev)) el.qbTopicSelect.value = prev;
  }

  function openQuickBuildModal() {
    if (!el.quickBuildModal) return;
    populateQuickBuildTopics();
    el.qbServiceName.value = "Sunday AM";
    el.qbServiceDate.value = getNextSundayISO();
    el.qbKeywordsInput.value = "";
    el.qbFavOnlyToggle.checked = state.favorites.size > 0;
    el.qbStatusMsg.classList.add("hidden");

    const roles = Array.isArray(state.quickBuildTemplate) && state.quickBuildTemplate.length > 0
      ? state.quickBuildTemplate
      : ["Opening", "Lord's Supper", "Before Sermon", "Invitation", "Closing"];

    state.qbSlots = roles.map((slot) => ({
      slot,
      hymnId: null,
      locked: false,
      candidates: [],
      candIndex: 0,
    }));

    renderQuickBuildSlots();
    el.quickBuildModal.classList.remove("hidden");
  }

  function closeQuickBuildModal() {
    if (el.quickBuildModal) el.quickBuildModal.classList.add("hidden");
    state.qbPickingSlotIndex = -1;
  }

  function getQuickBuildPool() {
    const favOnly = el.qbFavOnlyToggle && el.qbFavOnlyToggle.checked;
    return state.hymns.filter((h) => {
      if (!state.showSupplement && isSupplement(h)) return false;
      if (state.dontSing[h.id]) return false;
      if (favOnly && !state.favorites.has(h.id)) return false;
      return true;
    });
  }

let qbLastQueryKey = "";

  async function runQuickBuildGenerate() {
    const pool = getQuickBuildPool();
    if (pool.length === 0) {
      el.qbStatusMsg.textContent = el.qbFavOnlyToggle.checked
        ? "No favorited songs available. Uncheck 'Favorites only' or add favorites first."
        : "No eligible songs available in the active hymnal.";
      el.qbStatusMsg.classList.remove("hidden");
      return;
    }

    const sermonTopicNorm = normalizeTopicKey(el.qbTopicSelect.value);
    const keywords = parseQuickBuildKeywords(el.qbKeywordsInput.value);
    const favOnly = Boolean(el.qbFavOnlyToggle && el.qbFavOnlyToggle.checked);
    const queryKey = `${sermonTopicNorm}|${keywords.join(",")}|${favOnly}|${pool.length}`;
    const isRepeatPress = queryKey === qbLastQueryKey;
    qbLastQueryKey = queryKey;

    const lyricsData = keywords.length > 0 ? await loadPdLyrics() : pdLyricsCache;

    // Reserve locked/manually chosen songs first
    const usedKeys = new Set();
    state.qbSlots.forEach((s) => {
      if (s.locked && s.hymnId) {
        const h = state.hymnMap.get(String(s.hymnId));
        if (h) markHymnUsedInSet(h, usedKeys);
      }
    });

    // Process Lord's Supper & Invitation first so they get priority
    const order = state.qbSlots
      .map((s, idx) => ({ idx, kind: classifyQuickBuildRole(s.slot) }))
      .sort((a, b) => {
        const rank = (k) => (k === "lordsSupper" ? 0 : k === "invitation" ? 1 : 2);
        return rank(a.kind) - rank(b.kind);
      });

    let filled = 0;
    order.forEach(({ idx }) => {
      const slotObj = state.qbSlots[idx];
      if (slotObj.locked && slotObj.hymnId) return;

      const canCycleExisting =
        isRepeatPress &&
        slotObj.scoredSlot === slotObj.slot &&
        Array.isArray(slotObj.candidates) &&
        slotObj.candidates.length > 1 &&
        slotObj.hymnId;

      if (canCycleExisting) {
        const total = slotObj.candidates.length;
        let picked = false;
        for (let step = 1; step <= total; step++) {
          const nextIdx = (slotObj.candIndex + step) % total;
          const candId = slotObj.candidates[nextIdx];
          const candHymn = state.hymnMap.get(String(candId));
          if (candHymn && !isHymnUsedInSet(candHymn, usedKeys)) {
            slotObj.candIndex = nextIdx;
            slotObj.hymnId = candId;
            markHymnUsedInSet(candHymn, usedKeys);
            filled++;
            picked = true;
            break;
          }
        }
        if (picked) return;
      }

      // Fresh score for new criteria, empty slot, or changed role
      const prevId = slotObj.hymnId;
      const ranked = pool
        .filter((h) => !isHymnUsedInSet(h, usedKeys))
        .map((h) => ({
          hymn: h,
          score: scoreHymnForSlot(h, slotObj.slot, sermonTopicNorm, keywords, lyricsData),
        }))
        .sort((a, b) => b.score - a.score);

      slotObj.candidates = ranked.slice(0, 25).map((r) => r.hymn.id);
      slotObj.scoredSlot = slotObj.slot;
      slotObj.candIndex = 0;

      if (slotObj.candidates.length > 1 && slotObj.candidates[0] === prevId) {
        slotObj.candIndex = 1;
      }

      if (slotObj.candidates.length > 0) {
        const chosenId = slotObj.candidates[slotObj.candIndex];
        slotObj.hymnId = chosenId;
        const chosenHymn = state.hymnMap.get(String(chosenId));
        if (chosenHymn) markHymnUsedInSet(chosenHymn, usedKeys);
        filled++;
      } else {
        slotObj.hymnId = null;
      }
    });

    el.qbStatusMsg.textContent = `Filled ${filled} slot${filled === 1 ? "" : "s"}. Use Shuffle or Pick to fine-tune.`;
    el.qbStatusMsg.classList.remove("hidden");
    renderQuickBuildSlots();
  }

  function shuffleQuickBuildSlot(slotIndex) {
    const slotObj = state.qbSlots[slotIndex];
    if (!slotObj || !Array.isArray(slotObj.candidates) || slotObj.candidates.length <= 1) return;

    const usedByOthers = new Set();
    state.qbSlots.forEach((s, i) => {
      if (i !== slotIndex && s.hymnId) {
        const h = state.hymnMap.get(String(s.hymnId));
        if (h) markHymnUsedInSet(h, usedByOthers);
      }
    });

    const total = slotObj.candidates.length;
    for (let step = 1; step <= total; step++) {
      const nextIdx = (slotObj.candIndex + step) % total;
      const candId = slotObj.candidates[nextIdx];
      const candHymn = state.hymnMap.get(String(candId));
      if (candHymn && !isHymnUsedInSet(candHymn, usedByOthers)) {
        slotObj.candIndex = nextIdx;
        slotObj.hymnId = candId;
        renderQuickBuildSlots();
        return;
      }
    }
  }

  function makeSongPickerButton(label, onPick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "qb-icon-btn";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.innerHTML =
      '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><line x1="16.5" y1="16.5" x2="21" y2="21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    button.addEventListener("click", onPick);
    return button;
  }

  // The handle moves the whole slot, including role and cue.
  function makeSlotHandle(row, index, move) {
    row.dataset.slotIndex = String(index);
    const handle = document.createElement("button");
    handle.type = "button";
    handle.className = "qb-drag-handle";
    handle.title = "Drag to reorder or use the up and down arrow keys";
    handle.setAttribute("aria-label", "Move slot " + (index + 1));
    handle.setAttribute("aria-keyshortcuts", "ArrowUp ArrowDown");
    handle.innerHTML =
      '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="5.5" cy="3.5" r="1.3" fill="currentColor"/><circle cx="10.5" cy="3.5" r="1.3" fill="currentColor"/><circle cx="5.5" cy="8" r="1.3" fill="currentColor"/><circle cx="10.5" cy="8" r="1.3" fill="currentColor"/><circle cx="5.5" cy="12.5" r="1.3" fill="currentColor"/><circle cx="10.5" cy="12.5" r="1.3" fill="currentColor"/></svg>';
    handle.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      const sibling = e.key === "ArrowUp" ? row.previousElementSibling : row.nextElementSibling;
      if (!sibling) return;
      const list = row.parentElement;
      const to = Number(sibling.dataset.slotIndex);
      move(index, to);
      list.querySelector(`[data-slot-index="${to}"] .qb-drag-handle`)?.focus();
    });
    handle.addEventListener("pointerdown", (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      const list = row.parentElement;
      const scroll = list.closest(".setlist-editor-scroll, .qb-body");
      let target = null;
      let frame = 0;
      row.classList.add("is-dragging");

      function highlight(x, y) {
        const hit = document.elementFromPoint(x, y)?.closest("[data-slot-index]");
        const next = hit?.parentElement === list && hit !== row ? hit : null;
        if (target === next) return;
        target?.classList.remove("is-drag-over", "drop-after");
        target = next;
        if (target) {
          target.classList.add("is-drag-over");
          target.classList.toggle("drop-after", Number(target.dataset.slotIndex) > index);
        }
      }

      function track(event) {
        if (event.pointerId !== e.pointerId) return;
        cancelAnimationFrame(frame);
        const { clientX: x, clientY: y } = event;
        highlight(x, y);
        if (!scroll) return;
        const rect = scroll.getBoundingClientRect();
        if (x < rect.left || x > rect.right) return;
        const step = y < rect.top + 36 ? -7 : y > rect.bottom - 36 ? 7 : 0;
        if (step) frame = requestAnimationFrame(() => {
          const before = scroll.scrollTop;
          scroll.scrollTop += step;
          if (scroll.scrollTop !== before) track(event);
        });
      }

      function finish(event) {
        if (event.pointerId !== e.pointerId) return;
        cancelAnimationFrame(frame);
        handle.removeEventListener("pointermove", track);
        handle.removeEventListener("pointerup", finish);
        handle.removeEventListener("lostpointercapture", finish);
        row.classList.remove("is-dragging");
        if (event.type === "pointerup") highlight(event.clientX, event.clientY);
        target?.classList.remove("is-drag-over", "drop-after");
        if (event.type === "pointerup" && target && row.isConnected) {
          move(index, Number(target.dataset.slotIndex));
        }
      }

      handle.addEventListener("pointermove", track);
      handle.addEventListener("pointerup", finish);
      handle.addEventListener("lostpointercapture", finish);
    });
    return handle;
  }

  function renderQuickBuildSlots() {
    if (!el.qbSlotsList) return;
    el.qbSlotsList.innerHTML = "";

    const frag = document.createDocumentFragment();

    const moveSlot = (from, to) => {
      const [moved] = state.qbSlots.splice(from, 1);
      state.qbSlots.splice(to, 0, moved);
      renderQuickBuildSlots();
    };

    state.qbSlots.forEach((slotObj, idx) => {
      const row = document.createElement("div");
      row.className = "qb-slot-row" + (slotObj.locked ? " is-locked" : "");

      const top = document.createElement("div");
      top.className = "qb-slot-top";

      const roleSel = document.createElement("select");
      roleSel.className = "slot-select qb-role-select";
      populateSlotSelect(roleSel, slotObj.slot);
      roleSel.addEventListener("change", () => {
        slotObj.slot = roleSel.value;
        slotObj.candidates = [];
        shufBtn.disabled = true;
      });

      const actions = document.createElement("div");
      actions.className = "qb-slot-actions";

      // Shuffle icon button
      const shufBtn = document.createElement("button");
      shufBtn.type = "button";
      shufBtn.className = "qb-icon-btn";
      shufBtn.title = "Shuffle to next match";
      shufBtn.setAttribute("aria-label", "Shuffle to next match");
      shufBtn.disabled = slotObj.locked || !slotObj.candidates || slotObj.candidates.length <= 1;
      shufBtn.innerHTML =
        '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><polyline points="16 3 21 3 21 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><line x1="4" y1="20" x2="21" y2="3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><polyline points="21 16 21 21 16 21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><line x1="15" y1="15" x2="21" y2="21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><line x1="4" y1="4" x2="9" y2="9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
      shufBtn.addEventListener("click", () => shuffleQuickBuildSlot(idx));

      const pickBtn = makeSongPickerButton("Pick song manually", () => {
        state.qbPickingSlotIndex = idx;
        openSongPicker("quickbuild");
      });

      // Lock / Unlock icon button
      const lockBtn = document.createElement("button");
      lockBtn.type = "button";
      lockBtn.className = "qb-icon-btn" + (slotObj.locked ? " is-active" : "");
      lockBtn.title = slotObj.locked ? "Unlock slot" : "Lock slot";
      lockBtn.setAttribute("aria-label", slotObj.locked ? "Unlock slot" : "Lock slot");
      lockBtn.disabled = !slotObj.hymnId;
      lockBtn.innerHTML = slotObj.locked
        ? '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
        : '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
      lockBtn.addEventListener("click", () => {
        slotObj.locked = !slotObj.locked;
        renderQuickBuildSlots();
      });

      // Remove slot icon button
      const rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "qb-icon-btn is-remove";
      rmBtn.title = "Remove slot";
      rmBtn.setAttribute("aria-label", "Remove slot");
      rmBtn.innerHTML =
        '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><line x1="18" y1="6" x2="6" y2="18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
      rmBtn.addEventListener("click", () => {
        state.qbSlots.splice(idx, 1);
        renderQuickBuildSlots();
      });

      actions.appendChild(shufBtn);
      actions.appendChild(pickBtn);
      actions.appendChild(lockBtn);
      actions.appendChild(rmBtn);

      const leftWrap = document.createElement("div");
      leftWrap.className = "qb-slot-left";

      leftWrap.appendChild(makeSlotHandle(row, idx, moveSlot));
      leftWrap.appendChild(roleSel);
      top.appendChild(leftWrap);
      top.appendChild(actions);

      const songRow = document.createElement("div");
      const h = slotObj.hymnId ? state.hymnMap.get(String(slotObj.hymnId)) : null;
      if (h) {
        songRow.className = "qb-slot-song";
        const main = document.createElement("div");
        main.className = "qb-slot-song-main";

        const num = document.createElement("span");
        num.className = "qb-slot-num";
        num.textContent = shouldShowBookBadgeForHymn(h) ? `${h.bookCode} #${h.number_str}` : `#${h.number_str}`;

        const title = document.createElement("span");
        title.className = "qb-slot-title";
        title.textContent = h.title;

        main.appendChild(num);
        main.appendChild(title);

        const keyTag = document.createElement("span");
        keyTag.className = "key-tag";
        keyTag.textContent = getEffectiveKeyForHymn(h);

        songRow.appendChild(main);
        songRow.appendChild(keyTag);
      } else {
        songRow.className = "qb-slot-song is-empty";
        songRow.textContent = "Empty — tap Fill Slots or pick manually";
      }

      row.appendChild(top);
      row.appendChild(songRow);
      frag.appendChild(row);
    });

    el.qbSlotsList.appendChild(frag);
  }

  function renderSetlistsHome() {
    const sorted = [...state.setlists].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    el.setlistsList.innerHTML = "";

    if (sorted.length === 0) {
      el.setlistsEmpty.classList.remove("hidden");
      return;
    }
    el.setlistsEmpty.classList.add("hidden");

    const frag = document.createDocumentFragment();
    sorted.forEach((sl) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "setlist-card";
      card.dataset.setlistId = sl.id;

      const top = document.createElement("div");
      top.className = "setlist-card-top";

      const title = document.createElement("span");
      title.className = "setlist-card-title";
      title.textContent = sl.name || "Untitled Service";

      const date = document.createElement("span");
      date.className = "setlist-card-date";
      date.textContent = formatDisplayDate(sl.date);

      top.appendChild(title);
      top.appendChild(date);

      const meta = document.createElement("div");
      meta.className = "setlist-card-meta";

      const countTxt = document.createElement("span");
      const songItems = (sl.items || []).filter((it) => !isWorshipElementItem(it));
      const elemCount = (sl.items || []).length - songItems.length;
      const songNums = songItems
        .map((it) => {
          const h = state.hymnMap.get(String(it.hymnId));
          return h ? `#${h.number_str}` : "";
        })
        .filter(Boolean)
        .join(", ");
      const countParts = [];
      if (songItems.length > 0) countParts.push(`${songItems.length} song${songItems.length === 1 ? "" : "s"}`);
      if (elemCount > 0) countParts.push(`${elemCount} element${elemCount === 1 ? "" : "s"}`);
      if (countParts.length === 0) {
        countTxt.textContent = "No songs yet";
      } else {
        countTxt.textContent = songNums ? `${countParts.join(", ")} · ${songNums}` : countParts.join(", ");
      }
      meta.appendChild(countTxt);

      if (sl.loggedAt) {
        const badge = document.createElement("span");
        badge.className = "logged-badge";
        badge.textContent = "Logged";
        meta.appendChild(badge);
      }

      card.appendChild(top);
      card.appendChild(meta);
      frag.appendChild(card);
    });

    el.setlistsList.appendChild(frag);
  }

  function openSetlistEditor(setlistId) {
    const sl = getSetlistById(setlistId);
    if (!sl) return;
    state.activeSetlistId = sl.id;
    state.setlistSettingsOpen = false;
    el.setlistsHome.classList.add("hidden");
    if (el.setlistSettings) el.setlistSettings.classList.add("hidden");
    el.setlistEditor.classList.remove("hidden");
    el.setlistStatusMsg.classList.add("hidden");
    syncSetlistFooterElementsUI();
    renderSetlistEditor();
  }

  function closeSetlistEditor() {
    state.activeSetlistId = null;
    state.setlistSettingsOpen = false;
    el.setlistEditor.classList.add("hidden");
    if (el.setlistSettings) el.setlistSettings.classList.add("hidden");
    el.setlistsHome.classList.remove("hidden");
    renderSetlistsHome();
  }

  function renderSetlistEditor() {
    const sl = getSetlistById(state.activeSetlistId);
    if (!sl) {
      closeSetlistEditor();
      return;
    }

    el.setlistNameInput.value = sl.name || "";
    el.setlistDateInput.value = sl.date || "";
    el.setlistNotesInput.value = sl.notes || "";

    const songItems = (sl.items || []).filter((it) => !isWorshipElementItem(it));
    el.startPodiumBtn.disabled = sl.items.length === 0;
    el.logSetlistSungBtn.disabled = songItems.length === 0;
    el.logSetlistSungBtn.textContent = sl.loggedAt ? "Log Service Again" : "Log Service as Sung";
    syncSetlistFooterElementsUI();
    updatePrecacheButtonUI(sl);

    // Key progression strip (songs only)
    el.keyProgressionItems.innerHTML = "";
    if (songItems.length > 0) {
      el.keyProgressionBar.classList.remove("hidden");
      songItems.forEach((it, idx) => {
        const h = state.hymnMap.get(String(it.hymnId));
        const keyTxt = getEffectiveKeyForHymn(h);
        const span = document.createElement("span");
        span.textContent = keyTxt;
        el.keyProgressionItems.appendChild(span);
        if (idx < songItems.length - 1) {
          const arr = document.createElement("span");
          arr.className = "key-prog-arrow";
          arr.textContent = "→";
          el.keyProgressionItems.appendChild(arr);
        }
      });
    } else {
      el.keyProgressionBar.classList.add("hidden");
    }

    // Song & Worship Element rows
    el.setlistSongsList.innerHTML = "";
    if (sl.items.length === 0) {
      el.setlistSongsEmpty.classList.remove("hidden");
      return;
    }
    el.setlistSongsEmpty.classList.add("hidden");

    const frag = document.createDocumentFragment();
    const moveItem = (from, to) => {
      const runner = state.runner?.setlistId === sl.id ? state.runner : null;
      const current = runner && sl.items[runner.index];
      const [moved] = sl.items.splice(from, 1);
      sl.items.splice(to, 0, moved);
      if (current) runner.index = sl.items.indexOf(current);
      saveSetlists();
      renderSetlistEditor();
      updateRunnerBar();
    };

    sl.items.forEach((it, idx) => {
      const isElem = isWorshipElementItem(it);
      const h = isElem ? null : state.hymnMap.get(String(it.hymnId));

      const card = document.createElement("div");
      card.className = isElem ? "setlist-song-item setlist-element-item" : "setlist-song-item";

      const top = document.createElement("div");
      top.className = "setlist-song-top";

      const slotSelect = document.createElement("select");
      slotSelect.className = isElem ? "slot-select slot-select-element" : "slot-select";
      if (isElem) {
        WORSHIP_ELEMENTS.forEach((elemName) => {
          const opt = document.createElement("option");
          opt.value = elemName;
          opt.textContent = elemName;
          if ((it.element || "Other") === elemName) opt.selected = true;
          slotSelect.appendChild(opt);
        });
        slotSelect.addEventListener("change", () => {
          it.element = slotSelect.value;
          saveSetlists();
          renderSetlistEditor();
          updateRunnerBar();
        });
      } else {
        populateSlotSelect(slotSelect, it.slot || "Other");
        slotSelect.addEventListener("change", () => {
          it.slot = slotSelect.value;
          saveSetlists();
          updateRunnerBar();
        });
      }

      const controls = document.createElement("div");
      controls.className = "slot-item-controls";

      if (!isElem) {
        controls.appendChild(makeSongPickerButton("Replace song", () => openSongPicker("replace", it)));
      }

      const rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "btn-slot-remove";
      rmBtn.textContent = "×";
      rmBtn.title = "Remove from songlist";
      rmBtn.addEventListener("click", () => {
        sl.items.splice(idx, 1);
        saveSetlists();
        renderSetlistEditor();
        if (state.runner?.setlistId === sl.id) {
          if (!sl.items.length) return closeSongMobile();
          if (idx === state.runner.index) return startPodiumAt(sl.id, Math.min(idx, sl.items.length - 1));
          if (idx < state.runner.index) state.runner.index--;
          updateRunnerBar();
        }
      });

      controls.appendChild(rmBtn);

      const cueInput = document.createElement("input");
      cueInput.type = "text";
      cueInput.className = "slot-cue-input";
      cueInput.placeholder = isElem ? "Details (e.g. leader, passage)…" : "v. 1, 2, 4…";
      cueInput.value = it.cue || "";
      cueInput.title = isElem ? "Worship element details" : "Verse selection or leader cue";

      top.appendChild(makeSlotHandle(card, idx, moveItem));
      top.appendChild(slotSelect);
      top.appendChild(cueInput);
      top.appendChild(controls);

      if (isElem) {
        const mainBtn = document.createElement("button");
        mainBtn.type = "button";
        mainBtn.className = "setlist-element-main";
        mainBtn.addEventListener("click", () => startPodiumAt(sl.id, idx));

        const titleEl = document.createElement("span");
        titleEl.className = "setlist-element-title";
        titleEl.textContent = it.element || "Worship Element";

        const detailEl = document.createElement("span");
        detailEl.className = "setlist-element-detail";
        detailEl.textContent = (it.cue || "").trim();

        cueInput.addEventListener("input", () => {
          it.cue = cueInput.value;
          detailEl.textContent = it.cue.trim();
          saveSetlists();
          updateRunnerBar();
        });

        mainBtn.appendChild(titleEl);
        mainBtn.appendChild(detailEl);
        card.appendChild(top);
        card.appendChild(mainBtn);
      } else {
        cueInput.addEventListener("input", () => {
          it.cue = cueInput.value;
          saveSetlists();
          updateRunnerBar();
        });

        const mainBtn = document.createElement("button");
        mainBtn.type = "button";
        mainBtn.className = "setlist-song-main";
        mainBtn.addEventListener("click", () => startPodiumAt(sl.id, idx));

        const numEl = document.createElement("span");
        numEl.className = "setlist-song-num";
        numEl.textContent = h
          ? (shouldShowBookBadgeForHymn(h) ? `${h.bookCode} #${h.number_str}` : `#${h.number_str}`)
          : "#" + String(it.hymnId).split(":").pop();

        const titleEl = document.createElement("span");
        titleEl.className = "setlist-song-title";
        titleEl.textContent = h ? h.title : "Song unavailable · Use hymnal";

        const keyEl = document.createElement("span");
        keyEl.className = "key-tag";
        keyEl.textContent = getEffectiveKeyForHymn(h);

        mainBtn.appendChild(numEl);
        mainBtn.appendChild(titleEl);
        mainBtn.appendChild(keyEl);

        card.appendChild(top);
        card.appendChild(mainBtn);
      }

      frag.appendChild(card);
    });

    el.setlistSongsList.appendChild(frag);
  }

  // =========================================================================
  // Podium / Setlist Runner Mode
  // =========================================================================
  function setElementRunnerMode(active) {
    if (el.detailHeader) el.detailHeader.classList.toggle("hidden", active);
    if (el.detailScroll) el.detailScroll.classList.toggle("hidden", active);
    if (el.pitchBar) el.pitchBar.classList.toggle("hidden", active);
    if (el.elementRunnerView) el.elementRunnerView.classList.toggle("hidden", !active);
  }

  function serviceItemLabel(item) {
    if (isWorshipElementItem(item)) return item.element || "Worship Element";
    const h = state.hymnMap.get(String(item.hymnId));
    if (!h) return physicalHymnalLabel(item);
    const prefix = shouldShowBookBadgeForHymn(h) ? h.bookCode + " " : "";
    return prefix + "#" + h.number_str + " " + h.title;
  }

  function physicalHymnalLabel(item) {
    const h = state.hymnMap.get(String(item.hymnId));
    const bookId = getBookIdFromHymnId(item.hymnId);
    const book = h ? h.bookCode : HYMNALS[bookId]?.code;
    const number = h ? h.number_str : String(item.hymnId).split(":").pop();
    return "Use hymnal #" + number + (book && (!h || shouldShowBookBadgeForHymn(h)) ? " · " + book : "");
  }

  function startPodiumAt(setlistId, index) {
    const sl = getSetlistById(setlistId);
    const item = sl?.items[index];
    if (!item) return;
    state.runner = { setlistId, index };
    el.runnerHymnal.classList.add("hidden");
    el.fsOverlay.classList.remove("service-card", "service-no-scan");
    el.setlistRunnerBar.scrollTop = 0;
    const hymn = !isWorshipElementItem(item) && state.hymnMap.get(String(item.hymnId));
    if (hymn) {
      openSong(hymn.id, { keepRunner: true });
      if (state.isFullscreen && hymn.has_scan) openFullscreen();
    } else {
      // Never leave a previous score or its audio active on an unavailable item.
      pitchPipe.stopSustained();
      pitchPipe.stopArpeggio();
      stopTunePlayback();
      setPracticeOpen(false);
      el.detailEmpty.classList.add("hidden");
      el.detailContent.classList.remove("hidden");
      el.songDetailPane.classList.add("mobile-open");
      setElementRunnerMode(true);
    }
    updateRunnerBar();
    syncWakeLock();
  }

  function updateRunnerBar() {
    if (!state.runner) return;
    const { setlistId, index } = state.runner;
    const sl = getSetlistById(setlistId);
    const item = sl?.items[index];
    if (!item) return exitRunner();

    const isElem = isWorshipElementItem(item);
    const hymn = !isElem && state.hymnMap.get(String(item.hymnId));
    const cue = (item.cue || "").trim();
    const next = sl.items[index + 1];
    const upNext = next ? "Up next · " + serviceItemLabel(next) : "";
    const title = serviceItemLabel(item);
    el.detailContent.classList.add("in-service");
    el.setlistRunnerBar.classList.remove("hidden");
    el.setlistRunnerBar.classList.toggle("is-element", isElem);
    el.runnerSlotLabel.textContent = isElem ? title : (item.slot || "Song");
    el.runnerPosLabel.textContent = `${index + 1} of ${sl.items.length} · ${sl.name || "Service"}`;
    el.runnerPrevBtn.disabled = index === 0;
    el.runnerNextBtn.textContent = next ? "Next →" : "Finish Service";
    el.runnerNextBtn.setAttribute("aria-label", next ? "Next item in songlist" : "Finish Service");
    el.runnerSong.classList.toggle("hidden", !hymn);
    el.runnerTitle.textContent = title;
    el.runnerCue.textContent = cue;
    el.runnerUpNext.textContent = upNext;
    el.runnerHymnal.textContent = hymn && !hymn.has_scan ? physicalHymnalLabel(item) : "";
    el.runnerHymnal.classList.toggle("hidden", !hymn || hymn.has_scan);

    if (!hymn) {
      el.runnerCardLabel.textContent = isElem ? "Worship Element" : "Song unavailable";
      el.elementRunnerTitle.textContent = title;
      el.elementRunnerCue.textContent = cue;
      el.elementRunnerCue.classList.toggle("hidden", !cue);
      el.elementRunnerUpNext.textContent = upNext;
      el.elementRunnerUpNext.classList.toggle("hidden", !upNext);
      el.elementRunnerView.scrollTop = 0;
    }
    el.fsOverlay.classList.toggle("service-card", !hymn);
    el.fsOverlay.classList.toggle("service-no-scan", !!hymn && !hymn.has_scan);
    updateHymnNavButtons();
  }

  // Move the same controls and fallback views into the overlay. Only one set
  // of service navigation buttons should ever be visible or focusable.
  function placeServiceControls(fullscreen) {
    el.fsOverlay.classList.toggle("in-service", fullscreen);
    if (fullscreen) {
      el.fsOverlay.prepend(el.setlistRunnerBar);
      el.fsOverlay.append(el.elementRunnerView, el.runnerHymnal);
    } else {
      el.detailHeader.after(el.setlistRunnerBar, el.elementRunnerView);
      el.sheetSection.before(el.runnerHymnal);
    }
  }

  function exitRunner() {
    if (!state.runner) return;
    closeFullscreen();
    state.runner = null;
    window.SongLeaderCloud?.afterService?.();
    el.detailContent.classList.remove("in-service");
    el.setlistRunnerBar.classList.add("hidden");
    el.runnerHymnal.classList.add("hidden");
    el.fsOverlay.classList.remove("service-card", "service-no-scan");
    setElementRunnerMode(false);
    if (!state.selectedId) {
      el.detailContent.classList.add("hidden");
      el.detailEmpty.classList.remove("hidden");
    }
    el.songDetailPane.classList.remove("mobile-open");
    updateHymnNavButtons();
    syncWakeLock();
  }

  function copySetlistToClipboard(setlistId) {
    const sl = getSetlistById(setlistId);
    if (!sl) return;
    const lines = [];
    const header = sl.date ? `${sl.name || "Worship Service"} — ${formatDisplayDate(sl.date)}` : (sl.name || "Worship Service");
    lines.push(header);
    if (sl.notes && sl.notes.trim()) lines.push(sl.notes.trim());
    lines.push("");

    sl.items.forEach((it) => {
      if (isWorshipElementItem(it)) {
        const cuePart = it.cue && it.cue.trim() ? ` — ${it.cue.trim()}` : "";
        lines.push(`[${it.element || "Element"}]${cuePart}`);
        return;
      }
      const h = state.hymnMap.get(String(it.hymnId));
      if (!h) return;
      const numLabel = shouldShowBookBadgeForHymn(h) ? `${h.bookCode} #${h.number_str}` : `#${h.number_str}`;
      const keyTxt = getEffectiveKeyForHymn(h);
      const keyPart = keyTxt && keyTxt !== "—" ? ` (${keyTxt})` : "";
      const cuePart = it.cue && it.cue.trim() ? ` — ${it.cue.trim()}` : "";
      lines.push(`${it.slot || "Song"}: ${numLabel} ${h.title}${keyPart}${cuePart}`);
    });

    const text = lines.join("\n");
    const done = () => showToast("Setlist copied to clipboard!", 2000);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => {
        fallbackCopyText(text);
        done();
      });
    } else {
      fallbackCopyText(text);
      done();
    }
  }

  function fallbackCopyText(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (_) {}
    ta.remove();
  }

  function updateBrowseFilterUI() {
    let label = "";
    if (state.activeTopicBrowse) label = `Topic: ${state.activeTopicBrowse}`;
    else if (state.activeBibleBook) label = `Bible: ${state.activeBibleBook}`;
    else if (state.activeRotationFilter === "due90") label = "Rotation: Not sung in 90+ days";
    else if (state.activeRotationFilter === "due60") label = "Rotation: Not sung in 60+ days";
    else if (state.activeRotationFilter === "never") label = "Rotation: Never sung";

    const hasActive = Boolean(label);
    el.activeBrowseLabel.textContent = label;
    el.activeBrowseBar.classList.toggle("hidden", !hasActive);
    el.browseFiltersBtn.classList.toggle("active", hasActive);
    el.browseFiltersBtn.setAttribute("aria-pressed", String(hasActive));
  }

  function clearBrowseFilters() {
    state.activeTopicBrowse = "";
    state.activeBibleBook = "";
    state.activeRotationFilter = "";
    updateBrowseFilterUI();
    renderHymnList();
  }

  function openBrowseModal() {
    el.browseSearchInput.value = "";
    renderBrowseModalContent();
    el.browseModal.classList.remove("hidden");
  }

  function closeBrowseModal() {
    el.browseModal.classList.add("hidden");
  }

  function renderBrowseModalContent() {
    el.browseTabs.forEach((t) => {
      const act = t.dataset.browseTab === state.browseTab;
      t.classList.toggle("active", act);
      t.setAttribute("aria-selected", String(act));
    });

    const isRotation = state.browseTab === "rotation";
    el.browseSearchWrap.classList.toggle("hidden", isRotation);
    el.browseResultsList.innerHTML = "";

    const pool = getBrowsableHymns();
    const q = normalizeForSearch(el.browseSearchInput.value);
    const frag = document.createDocumentFragment();

    if (state.browseTab === "topics") {
      const counts = new Map();
      pool.forEach((h) => {
        h.topics.forEach((t) => counts.set(t, (counts.get(t) || 0) + 1));
      });
      const items = Array.from(counts.entries())
        .filter(([t]) => !q || normalizeForSearch(t).includes(q))
        .sort((a, b) => a[0].localeCompare(b[0]));

      items.forEach(([topic, cnt]) => {
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "browse-item-row";
        btn.innerHTML = `<span>${topic}</span><span class="browse-count">${cnt}</span>`;
        btn.addEventListener("click", () => {
          state.activeTopicBrowse = topic;
          state.activeBibleBook = "";
          state.activeRotationFilter = "";
          updateBrowseFilterUI();
          renderHymnList();
          closeBrowseModal();
        });
        li.appendChild(btn);
        frag.appendChild(li);
      });
    } else if (state.browseTab === "bible") {
      const counts = new Map();
      pool.forEach((h) => {
        const seen = new Set();
        h.scriptures.forEach((s) => {
          const bk = extractBibleBook(s);
          if (bk && !seen.has(bk)) {
            seen.add(bk);
            counts.set(bk, (counts.get(bk) || 0) + 1);
          }
        });
      });
      const items = Array.from(counts.entries())
        .filter(([bk]) => !q || normalizeForSearch(bk).includes(q))
        .sort((a, b) => {
          const ia = BIBLE_BOOK_ORDER.indexOf(a[0]);
          const ib = BIBLE_BOOK_ORDER.indexOf(b[0]);
          if (ia !== -1 && ib !== -1) return ia - ib;
          if (ia !== -1) return -1;
          if (ib !== -1) return 1;
          return a[0].localeCompare(b[0]);
        });

      items.forEach(([bk, cnt]) => {
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "browse-item-row";
        btn.innerHTML = `<span>${bk}</span><span class="browse-count">${cnt}</span>`;
        btn.addEventListener("click", () => {
          state.activeBibleBook = bk;
          state.activeTopicBrowse = "";
          state.activeRotationFilter = "";
          updateBrowseFilterUI();
          renderHymnList();
          closeBrowseModal();
        });
        li.appendChild(btn);
        frag.appendChild(li);
      });
    } else {
      const due90 = pool.filter((h) => { const d = state.lastSungMap.get(h.id); return !d || daysSinceISO(d) >= 90; }).length;
      const due60 = pool.filter((h) => { const d = state.lastSungMap.get(h.id); return !d || daysSinceISO(d) >= 60; }).length;
      const never = pool.filter((h) => !state.lastSungMap.get(h.id)).length;
      const favDue90 = pool.filter(isFavoriteDue).length;

      const options = [
        { key: "fav90", title: "Favorites Due for Rotation (90+ days)", sub: "Turns on ★ Favorites + Not sung in 90+ days", count: favDue90 },
        { key: "due90", title: "Not Sung in 90+ Days", sub: "Includes songs never logged", count: due90 },
        { key: "due60", title: "Not Sung in 60+ Days", sub: "Includes songs never logged", count: due60 },
        { key: "never", title: "Never Sung", sub: "Songs with no singing history yet", count: never },
      ];

      options.forEach((opt) => {
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "browse-item-row";
        btn.innerHTML = `<span>${opt.title}<span class="browse-item-sub">${opt.sub}</span></span><span class="browse-count">${opt.count}</span>`;
        btn.addEventListener("click", () => {
          state.activeTopicBrowse = "";
          state.activeBibleBook = "";
          if (opt.key === "fav90") {
            state.onlyFavorites = true;
            el.favFilterBtn.classList.add("active");
            el.favFilterBtn.setAttribute("aria-pressed", "true");
            state.activeRotationFilter = "due90";
          } else {
            state.activeRotationFilter = opt.key;
          }
          updateBrowseFilterUI();
          renderHymnList();
          closeBrowseModal();
        });
        li.appendChild(btn);
        frag.appendChild(li);
      });
    }

    el.browseResultsList.appendChild(frag);
  }

  // =========================================================================
  // Singing History (Stage 4)
  // =========================================================================
  function sortHistory(rows) {
    return rows.sort((a, b) => {
      const cmp = (b.date || "").localeCompare(a.date || "");
      if (cmp !== 0) return cmp;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  function saveHistory() {
    saveJSON(STORAGE_KEYS.HISTORY, sortHistory(state.history));
    refreshHistory();
  }

  function refreshHistory() {
    notifyCloudDataChanged();
    rebuildLastSungMap();
    refreshTagSelectorsAndStats();
    renderHymnList();
    renderHistoryTab();
    if (state.selectedId && state.hymnMap.has(state.selectedId)) {
      renderSongHistoryInDetail(state.hymnMap.get(state.selectedId));
    }
  }

  // The checked rows are a draft for History only. Keep the plan intact.
  let serviceReview = null;
  const alreadyLoggedWarning = el.finishServiceWarning.textContent;

  function openFinishService(sl) {
    if (!sl) return;
    const leading = state.runner?.setlistId === sl.id;
    serviceReview = { sl, leading, date: sl.date || getTodayISO(), trigger: document.activeElement };
    el.finishServiceTitle.textContent = leading ? "Finish Service" : "Log Service as Sung";
    el.finishServiceSummary.textContent = `${sl.name || "Worship Service"} · ${formatDisplayDate(serviceReview.date)}`;
    el.finishServiceWarning.textContent = alreadyLoggedWarning;
    el.finishServiceWarning.classList.toggle("hidden", !sl.loggedAt);
    el.finishSongList.innerHTML = "";
    sl.items.forEach((item) => {
      if (!isWorshipElementItem(item) && item.hymnId) {
        appendReviewSong(String(item.hymnId), item.slot || "Song");
      }
    });
    updateReviewCount();
    el.finishServiceModal.classList.remove("hidden");
    el.finishSongList.parentElement.scrollTop = 0;
    el.closeFinishServiceBtn.focus();
  }

  function appendReviewSong(id, role) {
    const h = state.hymnMap.get(id);
    const row = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.className = "toggle-checkbox";
    box.value = id;
    box.checked = true;
    const label = document.createElement("span");
    const book = h && shouldShowBookBadgeForHymn(h) ? h.bookCode + " " : "";
    label.textContent = h ? `${book}#${h.number_str} ${h.title}` : `Hymn ${id}`;
    const slot = document.createElement("small");
    slot.textContent = role;
    label.appendChild(slot);
    row.append(box, label);
    el.finishSongList.appendChild(row);
    return box;
  }

  function updateReviewCount() {
    const count = el.finishSongList.querySelectorAll("input:checked").length;
    const skip = count === 0 && serviceReview.leading;
    el.saveFinishServiceBtn.disabled = !count && !skip;
    el.saveFinishServiceBtn.textContent = skip ? "Finish without logging"
      : `Log ${count} song${count === 1 ? "" : "s"}`;
  }

  function closeFinishService() {
    el.finishServiceModal.classList.add("hidden");
    serviceReview?.trigger?.focus();
    serviceReview = null;
    window.SongLeaderCloud?.afterService?.();
  }

  function saveFinishService() {
    if (!serviceReview) return;
    const { sl, leading, date } = serviceReview;
    if (getSetlistById(sl.id) !== sl) {
      closeFinishService();
      showToast("The songlist changed. Open it again to review.");
      return;
    }
    const selected = Array.from(el.finishSongList.querySelectorAll("input:checked"));
    if (!selected.length && !leading) return;
    if (selected.length && sl.loggedAt &&
        !window.confirm("Already logged. Add the checked songs to History again?")) return;
    if (selected.length) {
      const loggedAt = new Date().toISOString();
      const entries = selected.map(box => ({
        id: makeId("hist"),
        hymnId: box.value,
        date,
        service: sl.name || "Worship Service",
        createdAt: Date.now(),
      }));
      const history = sortHistory([...entries.reverse(), ...state.history]);
      const plans = state.setlists.map(plan => plan === sl ? { ...plan, loggedAt } : plan);
      // Keep the review, live state and running service intact until both
      // writes succeed. The batch handles rollback of legacy guest keys.
      try {
        profiles.batch(profiles.checkpoint(), () => {
          libraryStorage.setItem(STORAGE_KEYS.SETLISTS, JSON.stringify(plans));
          libraryStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
        });
      } catch (err) {
        const message = err.name === "QuotaExceededError"
          ? "History was not saved. Free up device storage and try again."
          : "History was not saved. Check the library warning and browser storage before trying again.";
        el.setlistStatusMsg.textContent = message;
        el.finishServiceWarning.setAttribute("role", "alert");
        el.finishServiceWarning.textContent = message;
        el.finishServiceWarning.classList.remove("hidden");
        el.finishSongList.parentElement.scrollTop = 0;
        return;
      }
      state.history = history;
      sl.loggedAt = loggedAt;
      refreshHistory();
    }
    closeFinishService();
    if (leading) closeSongMobile();
    if (leading) {
      switchTab("setlists");
      openSetlistEditor(sl.id);
    } else {
      renderSetlistEditor();
    }
    el.setlistStatusMsg.textContent = selected.length
      ? `Logged ${selected.length} song${selected.length === 1 ? "" : "s"} to History (${formatDisplayDate(date)}).`
      : "Service finished without logging.";
    el.setlistStatusMsg.classList.remove("hidden");
    if (leading) showToast(el.setlistStatusMsg.textContent);
  }

  function logSongSung(hymnId, dateISO, serviceLabel = "") {
    const h = state.hymnMap.get(String(hymnId));
    if (!h) return;
    state.history.unshift({
      id: makeId("hist"),
      hymnId: h.id,
      date: dateISO || getTodayISO(),
      service: serviceLabel.trim(),
      createdAt: Date.now(),
    });
    saveHistory();
  }

  function deleteHistoryEntry(entryId) {
    state.history = state.history.filter((e) => e.id !== entryId);
    saveHistory();
  }

  function renderSongHistoryInDetail(hymn) {
    const entries = state.history.filter((e) => String(e.hymnId) === hymn.id);
    const lastDate = state.lastSungMap.get(hymn.id);

    if (lastDate) {
      const rec = formatRecency(lastDate);
      el.detailLastSungBadge.textContent = rec ? rec.text : `Last sung ${formatDisplayDate(lastDate)}`;
      el.detailLastSungBadge.classList.remove("hidden");
    } else {
      el.detailLastSungBadge.classList.add("hidden");
    }

    el.detailSongHistoryList.innerHTML = "";
    if (entries.length === 0) {
      el.songHistoryGroup.classList.add("hidden");
      return;
    }

    el.songHistoryGroup.classList.remove("hidden");
    entries.slice(0, 8).forEach((entry) => {
      const li = document.createElement("li");
      li.className = "song-history-item";

      const left = document.createElement("span");
      left.textContent = entry.service
        ? `${formatDisplayDate(entry.date)} · ${entry.service}`
        : formatDisplayDate(entry.date);

      const del = document.createElement("button");
      del.type = "button";
      del.className = "btn-history-del";
      del.textContent = "×";
      del.title = "Remove history entry";
      del.addEventListener("click", () => deleteHistoryEntry(entry.id));

      li.appendChild(left);
      li.appendChild(del);
      el.detailSongHistoryList.appendChild(li);
    });
  }

  function renderHistoryTab() {
    const q = normalizeForSearch(state.historyQuery);
    const filtered = state.history.filter((entry) => {
      const h = state.hymnMap.get(String(entry.hymnId));
      if (!h) return false;
      if (!q) return true;
      const hay = normalizeForSearch(`${h.number_str} ${h.title} ${h.alt_titles.join(" ")} ${entry.service || ""} ${entry.date || ""}`);
      return hay.includes(q);
    });

    el.historySummary.textContent = filtered.length
      ? `${filtered.length} logged song${filtered.length === 1 ? "" : "s"}`
      : "No matching history entries";

    el.historyList.innerHTML = "";
    if (filtered.length === 0) {
      el.historyEmpty.classList.remove("hidden");
      return;
    }
    el.historyEmpty.classList.add("hidden");

    // Group by date
    const groups = new Map();
    filtered.forEach((entry) => {
      const d = entry.date || "Unknown Date";
      if (!groups.has(d)) groups.set(d, []);
      groups.get(d).push(entry);
    });

    const frag = document.createDocumentFragment();
    groups.forEach((entries, dateISO) => {
      const groupDiv = document.createElement("div");
      groupDiv.className = "history-date-group";

      const heading = document.createElement("div");
      heading.className = "history-date-heading";
      const rec = formatRecency(dateISO);
      const dayLabel = document.createElement("span");
      dayLabel.textContent = formatDisplayDate(dateISO);
      const recencyLabel = document.createElement("span");
      recencyLabel.textContent = rec ? rec.text : "";
      heading.append(dayLabel, recencyLabel);
      groupDiv.appendChild(heading);

      entries.forEach((entry) => {
        const h = state.hymnMap.get(String(entry.hymnId));
        if (!h) return;

        const row = document.createElement("div");
        row.className = "history-entry-row";

        const num = document.createElement("span");
        num.className = "history-entry-num";
        num.textContent = shouldShowBookBadgeForHymn(h) ? `${h.bookCode} #${h.number_str}` : `#${h.number_str}`;
        num.addEventListener("click", () => openSong(h.id));

        const info = document.createElement("div");
        info.className = "history-entry-info";
        info.addEventListener("click", () => openSong(h.id));

        const title = document.createElement("div");
        title.className = "history-entry-title";
        title.textContent = h.title;
        info.appendChild(title);

        if (entry.service) {
          const svc = document.createElement("div");
          svc.className = "history-entry-service";
          svc.textContent = entry.service;
          info.appendChild(svc);
        }

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn-history-del";
        delBtn.textContent = "×";
        delBtn.title = "Delete history entry";
        delBtn.addEventListener("click", () => deleteHistoryEntry(entry.id));

        row.appendChild(num);
        row.appendChild(info);
        row.appendChild(delBtn);
        groupDiv.appendChild(row);
      });

      frag.appendChild(groupDiv);
    });

    el.historyList.appendChild(frag);
  }

  // =========================================================================
  // Modals: Add to Setlist, Song Picker, Mark as Sung
  // =========================================================================
  function openAddToSetlistModal(hymnId) {
    const hymn = state.hymnMap.get(String(hymnId));
    if (!hymn) return;

    el.addToSetlistSongLabel.textContent = `#${hymn.number_str} · ${hymn.title}`;
    el.targetSetlistSelect.innerHTML = "";

    const sorted = [...state.setlists].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    sorted.forEach((sl) => {
      const opt = document.createElement("option");
      opt.value = sl.id;
      opt.textContent = `${sl.name} (${formatDisplayDate(sl.date)})`;
      el.targetSetlistSelect.appendChild(opt);
    });

    const newOpt = document.createElement("option");
    newOpt.value = "__new__";
    newOpt.textContent = "+ Create New Service Songlist…";
    el.targetSetlistSelect.appendChild(newOpt);

    if (sorted.length === 0) {
      el.targetSetlistSelect.value = "__new__";
      el.inlineNewSetlistFields.classList.remove("hidden");
    } else {
      el.targetSetlistSelect.value = sorted[0].id;
      el.inlineNewSetlistFields.classList.add("hidden");
    }

    populateSlotSelect(el.targetSlotSelect);
    el.inlineSetlistName.value = "Sunday AM";
    el.inlineSetlistDate.value = getNextSundayISO();
    el.addToSetlistModal.classList.remove("hidden");
  }

  function closeAddToSetlistModal() {
    el.addToSetlistModal.classList.add("hidden");
  }

  function openSongPicker(mode, item = null) {
    state.pickerMode = mode;
    state.replacingItem = item;
    el.songPickerTitle.textContent = {
      setlist: "Add Song to Service",
      replace: "Replace Song — " + (item?.slot || "Other"),
      quickbuild: "Pick Song for Slot",
      finish: "Add Song to History",
      history: "Log Song to History",
    }[mode];
    el.pickerSlotRow.classList.toggle("hidden", mode !== "setlist");
    if (mode === "setlist") populateSlotSelect(el.pickerSlotSelect);
    el.songPickerInput.value = "";
    el.pickerDueOnly.checked = false;
    const planning = ["setlist", "replace", "quickbuild"].includes(mode);
    el.pickerDueOnly.parentElement.classList.toggle("hidden", !planning || !state.favorites.size);
    renderSongPickerResults();
    el.songPickerModal.classList.remove("hidden");
    setTimeout(() => el.songPickerInput.focus(), 40);
  }

  function closeSongPicker() {
    state.replacingItem = null;
    el.songPickerModal.classList.add("hidden");
    if (serviceReview) el.addFinishSongBtn.focus();
  }

  function renderSongPickerResults() {
    const q = el.songPickerInput.value;
    const matches = [];
    const dueOnly = el.pickerDueOnly.checked;

    for (const h of state.hymns) {
      if (dueOnly && (!isFavoriteDue(h) || (state.hideDontSing && state.dontSing[h.id]))) continue;
      if (!state.showSupplement && isSupplement(h)) continue;
      const score = scoreHymnMatch(h, q);
      if (score > 0) matches.push({ hymn: h, score });
    }

    if (q.trim()) {
      matches.sort((a, b) => (b.score - a.score) || ((a.hymn.number ?? 999999) - (b.hymn.number ?? 999999)));
    }

    el.songPickerResults.innerHTML = "";
    el.songPickerResults.scrollTop = 0;
    if (dueOnly && !matches.length) {
      const empty = document.createElement("li");
      empty.className = "picker-empty";
      empty.textContent = q.trim() ? "No due favorites match this search." :
        "No favorites are due in your current selection.";
      el.songPickerResults.appendChild(empty);
      return;
    }
    const top = dueOnly ? matches : matches.slice(0, 60);
    const frag = document.createDocumentFragment();

    top.forEach(({ hymn: h }) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "picker-row";
      if (state.dontSing[h.id]) btn.classList.add("is-dontsing");
      if (isSupplement(h)) btn.classList.add("is-supplement");

      const num = document.createElement("span");
      num.className = "hymn-num";
      num.textContent = (state.dontSing[h.id] ? "⊘ " : "") + (isMultiBookActive() ? `${h.bookCode} ${h.number_str}` : h.number_str);

      const info = document.createElement("div");
      info.className = "hymn-info";
      const t = document.createElement("div");
      t.className = "hymn-title-line";
      t.textContent = h.title;
      info.appendChild(t);

      const lastDate = state.lastSungMap.get(h.id);
      if (lastDate) {
        const rec = formatRecency(lastDate);
        const sub = document.createElement("div");
        sub.className = "hymn-sub-line";
        sub.textContent = rec ? rec.text : "";
        info.appendChild(sub);
      }

      const key = document.createElement("span");
      key.className = "key-tag";
      key.textContent = formatKeyBadge(getSongBaseKey(h));

      btn.appendChild(num);
      btn.appendChild(info);
      btn.appendChild(key);

     btn.addEventListener("click", () => {
        if (state.pickerMode === "setlist") {
          const added = addHymnToSetlist(state.activeSetlistId, h.id, el.pickerSlotSelect.value);
          if (added) closeSongPicker();
        } else if (state.pickerMode === "finish") {
          closeSongPicker();
          if (!serviceReview) return;
          const id = String(h.id);
          const existing = Array.from(el.finishSongList.querySelectorAll("input")).find((box) => box.value === id);
          const box = existing || appendReviewSong(id, "Added for History");
          box.checked = true;
          box.focus();
          updateReviewCount();
        } else if (state.pickerMode === "replace") {
          const sl = getSetlistById(state.activeSetlistId);
          const item = state.replacingItem;
          if (!item || !sl?.items.includes(item) || isWorshipElementItem(item) ||
              String(item.hymnId) === String(h.id)) {
            closeSongPicker();
            return;
          }
          if (!confirmSpecialSongForSetlist(h)) return;
          item.hymnId = h.id;
          closeSongPicker();
          saveSetlists();
          renderSetlistsHome();
          renderSetlistEditor();
          if (state.runner?.setlistId === sl.id && sl.items[state.runner.index] === item) {
            startPodiumAt(sl.id, state.runner.index);
          } else {
            updateRunnerBar();
          }
        } else if (state.pickerMode === "quickbuild") {
          const slotObj = state.qbSlots[state.qbPickingSlotIndex];
          if (slotObj) {
            slotObj.hymnId = h.id;
            slotObj.locked = true;
            renderQuickBuildSlots();
          }
          closeSongPicker();
        } else {
          closeSongPicker();
          openMarkSungModal(h.id);
        }
      });

      li.appendChild(btn);
      frag.appendChild(li);
    });

    el.songPickerResults.appendChild(frag);
  }

  let markSungTargetId = null;
  function openMarkSungModal(hymnId) {
    const h = state.hymnMap.get(String(hymnId));
    if (!h) return;
    markSungTargetId = h.id;
    el.markSungSongLabel.textContent = `#${h.number_str} · ${h.title}`;
    el.markSungDateInput.value = getTodayISO();
    el.markSungServiceInput.value = "Sunday AM";
    el.markSungModal.classList.remove("hidden");
  }

  function closeMarkSungModal() {
    el.markSungModal.classList.add("hidden");
    markSungTargetId = null;
  }

  // =========================================================================
  // Top-Center Anchored Zoom & Click-and-Drag Panning
  // =========================================================================
  function getNextZoomStop(current, direction) {
    if (direction > 0) {
      for (const s of ZOOM_STOPS) {
        if (s > current + 0.001) return s;
      }
      return ZOOM_STOPS[ZOOM_STOPS.length - 1];
    } else {
      for (let i = ZOOM_STOPS.length - 1; i >= 0; i--) {
        if (ZOOM_STOPS[i] < current - 0.001) return ZOOM_STOPS[i];
      }
      return ZOOM_STOPS[0];
    }
  }

  function applyCenteredZoom(viewport, pagesEl, resetBtn, level, isFs) {
    const prevLevel = isFs ? state.fsZoomLevel : state.zoomLevel;
    const clamped = Math.max(ZOOM_STOPS[0], Math.min(ZOOM_STOPS[ZOOM_STOPS.length - 1], level));

    const prevScrollWidth = viewport.scrollWidth;
    const clientWidth = viewport.clientWidth || 1;
    let centerRatio = 0.5;
    if (prevLevel > 1.0 && prevScrollWidth > clientWidth) {
      centerRatio = (viewport.scrollLeft + clientWidth / 2) / prevScrollWidth;
    }

    if (isFs) {
      state.fsZoomLevel = clamped;
    } else {
      state.zoomLevel = clamped;
    }

    const baseFitWidth = Math.max(240, clientWidth - 16);
    const targetWidthPx = Math.round(baseFitWidth * clamped);
    pagesEl.style.width = `${targetWidthPx}px`;

    const pct = `${Math.round(clamped * 100)}%`;
    resetBtn.textContent = clamped === 1.0 ? "Fit" : pct;

    const pannable = clamped > 1.0;
    viewport.classList.toggle("is-pannable", pannable);

    requestAnimationFrame(() => {
      const newScrollWidth = viewport.scrollWidth;
      if (newScrollWidth > clientWidth) {
        const targetScrollLeft = Math.round(centerRatio * newScrollWidth - clientWidth / 2);
        viewport.scrollLeft = Math.max(0, Math.min(newScrollWidth - clientWidth, targetScrollLeft));
      } else {
        viewport.scrollLeft = 0;
      }
    });
  }

  function enableDragPan(viewport) {
    let isDown = false;
    let startX = 0;
    let startY = 0;
    let startScrollLeft = 0;
    let startScrollTop = 0;

    viewport.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      if (viewport.scrollWidth <= viewport.clientWidth && viewport.scrollHeight <= viewport.clientHeight) return;

      isDown = true;
      startX = e.clientX;
      startY = e.clientY;
      startScrollLeft = viewport.scrollLeft;
      startScrollTop = viewport.scrollTop;
      viewport.classList.add("is-dragging");
      viewport.setPointerCapture(e.pointerId);
      e.preventDefault();
    });

    viewport.addEventListener("pointermove", (e) => {
      if (!isDown) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      viewport.scrollLeft = startScrollLeft - dx;
      viewport.scrollTop = startScrollTop - dy;
    });

    const stopDrag = (e) => {
      if (!isDown) return;
      isDown = false;
      viewport.classList.remove("is-dragging");
      try {
        viewport.releasePointerCapture(e.pointerId);
      } catch (_) {}
    };

    viewport.addEventListener("pointerup", stopDrag);
    viewport.addEventListener("pointercancel", stopDrag);
  }

  // =========================================================================
  // Song Detail, Personalization & Sheet Music Viewer
  // =========================================================================
  function renderPersonalUI(hymn) {
    const isFav = state.favorites.has(hymn.id);
    el.detailFavBtn.textContent = isFav ? "★" : "☆";
    el.detailFavBtn.classList.toggle("is-fav", isFav);
    el.detailFavBtn.setAttribute("aria-pressed", String(isFav));

    const dsEntry = state.dontSing[hymn.id];
    const isDS = Boolean(dsEntry);
    el.dontSingCheckbox.checked = isDS;
    el.dontSingReasonInput.classList.toggle("hidden", !isDS);
    el.dontSingReasonInput.value = isDS ? (dsEntry.reason || "") : "";

    el.dontSingBanner.classList.toggle("hidden", !isDS);
    el.dontSingBannerReason.textContent =
      isDS && dsEntry.reason ? ` — ${dsEntry.reason}` : "";

    if (el.startNoteSelect) el.startNoteSelect.value = state.startNotes[hymn.id] || hymn.start_note || "";
    el.songNotesInput.value = state.notes[hymn.id] || "";

    el.detailCustomTags.innerHTML = "";
    const songTags = state.customTags[hymn.id] || [];
    songTags.forEach((tag) => {
      const chip = document.createElement("span");
      chip.className = "custom-tag-chip";

      const txt = document.createElement("span");
      txt.textContent = tag;

      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "custom-tag-remove";
      rm.setAttribute("aria-label", `Remove tag ${tag}`);
      rm.textContent = "×";
      rm.addEventListener("click", () => removeCustomTag(hymn.id, tag));

      chip.appendChild(txt);
      chip.appendChild(rm);
      el.detailCustomTags.appendChild(chip);
    });

    renderSongHistoryInDetail(hymn);
  }

  function toggleFavorite(hymnId) {
    if (state.favorites.has(hymnId)) {
      state.favorites.delete(hymnId);
    } else {
      state.favorites.add(hymnId);
    }
    saveJSON(STORAGE_KEYS.FAVORITES, Array.from(state.favorites));
    notifyCloudDataChanged();

    const hymn = state.hymnMap.get(hymnId);
    if (hymn && state.selectedId === hymnId) {
      renderPersonalUI(hymn);
    }
    refreshTagSelectorsAndStats();
    renderHymnList();
  }

  function addCustomTag(hymnId, rawTag) {
    const tag = rawTag.trim().replace(/\s+/g, " ");
    if (!tag) return;

    const current = state.customTags[hymnId] ? [...state.customTags[hymnId]] : [];
    const exists = current.some((t) => t.toLowerCase() === tag.toLowerCase());
    if (!exists) {
      current.push(tag);
      state.customTags[hymnId] = current;
      saveJSON(STORAGE_KEYS.CUSTOM_TAGS, state.customTags);
      notifyCloudDataChanged();
    }

    const hymn = state.hymnMap.get(hymnId);
    if (hymn && state.selectedId === hymnId) {
      renderPersonalUI(hymn);
    }
    refreshTagSelectorsAndStats();
    renderHymnList();
  }

  function removeCustomTag(hymnId, tagToRemove) {
    const current = state.customTags[hymnId] || [];
    const next = current.filter((t) => t !== tagToRemove);
    if (next.length > 0) {
      state.customTags[hymnId] = next;
    } else {
      delete state.customTags[hymnId];
    }
    saveJSON(STORAGE_KEYS.CUSTOM_TAGS, state.customTags);
    notifyCloudDataChanged();

    const hymn = state.hymnMap.get(hymnId);
    if (hymn && state.selectedId === hymnId) {
      renderPersonalUI(hymn);
    }
    refreshTagSelectorsAndStats();
    renderHymnList();
  }

  // Only the Hymnal results can start this route. Keep the rendered verses
  // while viewing the song so Back can restore the exact reading position.
  let lyricsRoute = null;

  function selectHymnRow(id) {
    el.hymnList.querySelector(".hymn-row.selected")?.classList.remove("selected");
    const row = id && el.hymnList.querySelector(`.hymn-row[data-id="${CSS.escape(id)}"]`);
    if (row) row.classList.add("selected");
  }

  function clearLyricsRoute() {
    if (!lyricsRoute) return;
    if (!el.lyricsReader.classList.contains("hidden")) {
      el.lyricsReader.classList.add("hidden");
      el.detailEmpty.classList.remove("hidden");
      el.songDetailPane.classList.remove("mobile-open");
      selectHymnRow(null);
    }
    el.lyricsReaderBody.textContent = "";
    el.backToListBtn.classList.remove("to-lyrics");
    el.backToListBtn.setAttribute("aria-label", "Back to hymn list");
    el.backToListBtn.querySelector("span").textContent = "Back";
    lyricsRoute = null;
  }

  function showLyricsReader(hymn) {
    if (!hymn && !lyricsRoute) return;
    exitRunner();
    pitchPipe.stopSustained();
    pitchPipe.stopArpeggio();
    stopTunePlayback();
    state.selectedId = null;
    el.detailContent.classList.add("hidden");
    el.detailEmpty.classList.add("hidden");
    el.songDetailPane.classList.add("mobile-open");
    el.lyricsReader.classList.remove("hidden");
    const body = el.lyricsReaderBody;
    if (!hymn) {
      body.scrollTop = lyricsRoute.scrollTop;
      el.lyricsSongBtn.focus({ preventScroll: true });
      return;
    }
    lyricsRoute = { id: hymn.id, scrollTop: 0 };
    selectHymnRow(hymn.id);
    const book = shouldShowBookBadgeForHymn(hymn) ? hymn.bookCode + " " : "";
    el.lyricsReaderNumber.textContent = book + "#" + hymn.number_str;
    el.lyricsReaderTitle.textContent = hymn.title;
    renderLyricSections(body, searchableLyrics(hymn), normalizeForSearch(state.searchQuery));
    body.scrollTop = 0;
    const first = body.querySelector("mark");
    if (first) {
      const section = first.closest(".lyric-section");
      const start = body.getBoundingClientRect().top;
      // Keep the verse label visible unless a long verse would hide the hit.
      body.scrollTop = Math.max(section.getBoundingClientRect().top - start - 12,
        first.getBoundingClientRect().top - start - body.clientHeight / 3);
    }
    body.focus({ preventScroll: true });
  }

  function backFromSong() {
    if (!lyricsRoute) return closeSongMobile();
    if (el.lyricsReader.classList.contains("hidden")) return showLyricsReader();
    const row = el.hymnList.querySelector(".hymn-row.selected");
    clearLyricsRoute();
    (row || el.lyricsSearchBtn).focus({ preventScroll: true });
  }

  function openSong(hymnId, options = {}) {
    const hymn = state.hymnMap.get(String(hymnId));
    if (!hymn) return;

    if (!options.fromLyrics) clearLyricsRoute();
    if (!options.keepRunner) {
      exitRunner();
    }
    setElementRunnerMode(false);

    pitchPipe.stopSustained();
    pitchPipe.stopArpeggio();

    state.selectedId = hymn.id;
    state.highResLoaded = false;
    state.zoomLevel = 1.0;
    state.fsZoomLevel = 1.0;

    selectHymnRow(hymn.id);

    el.detailEmpty.classList.add("hidden");
    el.detailContent.classList.remove("hidden");
    el.songDetailPane.classList.add("mobile-open");

    const showDetailBook = shouldShowBookBadgeForHymn(hymn);
    el.detailBookBadge.textContent = hymn.bookCode || "PFTL";
    el.detailBookBadge.classList.toggle("hidden", !showDetailBook);
    el.detailNumber.textContent = `#${hymn.number_str}`;
    const baseKeyStr = getSongBaseKey(hymn);
    el.detailKeyBadge.textContent = baseKeyStr ? formatKeyBadge(baseKeyStr) : "No Key";
    el.detailHymnaryLink.href = hymn.hymnary_url || "#";

    if (el.detailHymnaryLink) {
      if (hymn.hymnary_url) {
        el.detailHymnaryLink.href = hymn.hymnary_url;
        el.detailHymnaryLink.classList.remove("hidden");
      } else {
        el.detailHymnaryLink.href = "#";
        el.detailHymnaryLink.classList.add("hidden");
      }
    }

    if (el.detailListenBtn) {
      el.detailListenBtn.classList.toggle("hidden", !hymn.youtube_url);
    }

    if (el.detailHymnStudyLink) {
      if (hymn.hymnstudies_url) {
        el.detailHymnStudyLink.href = hymn.hymnstudies_url;
        el.detailHymnStudyLink.classList.remove("hidden");
      } else {
        el.detailHymnStudyLink.href = "#";
        el.detailHymnStudyLink.classList.add("hidden");
      }
    }

    if (el.songResourcesGroup) {
      el.songResourcesGroup.classList.toggle("hidden", !hymn.youtube_url && !hymn.hymnstudies_url && !hymn.hymnary_url);
    }

    el.supplementBanner.classList.toggle("hidden", !isSupplement(hymn));

    el.detailTitle.textContent = hymn.title;
    if (hymn.alt_titles.length > 0) {
      el.detailAltTitles.textContent = `Also known as: ${hymn.alt_titles.join(" · ")}`;
      el.detailAltTitles.classList.remove("hidden");
    } else {
      el.detailAltTitles.classList.add("hidden");
    }
    el.detailFirstLine.textContent = hymn.first_line ? `"${hymn.first_line}"` : "";

    renderPersonalUI(hymn);
    renderSheetMusic(hymn, isHymnHighResCached(hymn));
    renderMetadata(hymn);
	updateTuneAvailabilityForSong(hymn);
    updatePitchUI();
    updateHymnNavButtons();

    el.detailScroll.scrollTop = 0;
  }

  function closeSongMobile() {
    clearLyricsRoute();
    exitRunner();
    pitchPipe.stopSustained();
    pitchPipe.stopArpeggio();
	stopTunePlayback();
    closeFullscreen();
    el.songDetailPane.classList.remove("mobile-open");
  }

  function syncHighResButtons(status) {
    const btns = [el.loadHighResBtn, el.fsHighResBtn];
    btns.forEach((btn) => {
      if (status === "loading") {
        btn.disabled = true;
        btn.textContent = "Loading…";
        btn.classList.remove("loaded");
      } else if (status === "loaded") {
        btn.disabled = true;
        btn.textContent = "High-Res ✓";
        btn.classList.add("loaded");
      } else {
        btn.disabled = false;
        btn.textContent = "High-Res";
        btn.classList.remove("loaded");
      }
    });
  }

  function buildPageElements(hymn, urls, onLoad, onError) {
    const frag = document.createDocumentFragment();
    const totalPages = urls.length;

    urls.forEach((url, idx) => {
      const wrap = document.createElement("div");
      wrap.className = "sheet-page-wrap";

      const img = document.createElement("img");
      img.className = "sheet-page-img";
      img.alt = `${hymn.title} — Page ${idx + 1}`;
      img.loading = "eager";
      img.draggable = false;
      img.src = url;

      img.addEventListener("load", () => {
        if (img.isConnected && hymn.id === state.selectedId && onLoad) onLoad();
      });
      img.addEventListener("error", () => {
        if (!img.isConnected || hymn.id !== state.selectedId) return;
        // A failed high-resolution request may still have a usable standard scan.
        if (img.getAttribute("src") !== hymn.scan_urls[idx]) {
          img.src = hymn.scan_urls[idx];
          if (onError) onError(true);
          return;
        }
        if (onError) onError(false);
        const notice = document.createElement("div");
        notice.className = "runner-hymnal";
        notice.textContent = "Page " + (idx + 1) + " unavailable · Use hymnal #" + hymn.number_str;
        img.replaceWith(notice);
      });

      wrap.appendChild(img);

      if (totalPages > 1) {
        const cap = document.createElement("span");
        cap.className = "sheet-page-caption";
        cap.textContent = `Page ${idx + 1} of ${totalPages}`;
        wrap.appendChild(cap);
      }

      frag.appendChild(wrap);
    });

    return frag;
  }

  function renderSheetMusic(hymn, useHighRes) {
    el.sheetPages.innerHTML = "";
    el.sheetViewport.scrollLeft = 0;
    el.sheetViewport.scrollTop = 0;

    const bookHasScans = bookHasAnyScans(hymn.bookId);
    if (!bookHasScans && !hymn.has_scan) {
      el.sheetSection.classList.add("hidden");
      el.loadHighResBtn.classList.add("hidden");
      el.fullscreenBtn.classList.add("hidden");
      return;
    }
    el.sheetSection.classList.remove("hidden");

    if (!hymn.has_scan || hymn.scan_urls.length === 0) {
      el.sheetPages.classList.add("hidden");
      el.noScanFallback.classList.remove("hidden");
      el.loadHighResBtn.classList.add("hidden");
      el.fullscreenBtn.classList.add("hidden");
      el.fallbackHymnaryBtn.href = hymn.hymnary_url || "#";
      el.scanStatusLabel.textContent = "Sheet Music";
      return;
    }

    el.sheetPages.classList.remove("hidden");
    el.noScanFallback.classList.add("hidden");
    el.loadHighResBtn.classList.remove("hidden");
    el.fullscreenBtn.classList.remove("hidden");

    const urls = useHighRes ? highResPages(hymn) : hymn.scan_urls;
    const totalPages = urls.length;

    if (useHighRes) {
      syncHighResButtons("loading");
      el.scanStatusLabel.textContent = "Loading High-Res (~15s)…";
    } else {
      syncHighResButtons("idle");
      el.scanStatusLabel.textContent = totalPages > 1 ? `Sheet Music (${totalPages} pages)` : "Sheet Music";
    }

    let loadedCount = 0;
    let failed = false;

    const onLoad = () => {
      loadedCount++;
      if (useHighRes && !failed && loadedCount === totalPages) {
        state.highResLoaded = true;
        syncHighResButtons("loaded");
        el.scanStatusLabel.textContent = totalPages > 1 ? `Sheet Music · High-Res (${totalPages} pages)` : "Sheet Music · High-Res";
      }
    };

    const onError = (retrying) => {
      failed = true;
      state.highResLoaded = false;
      syncHighResButtons("idle");
      el.scanStatusLabel.textContent = retrying ? "High-res unavailable" : "Sheet music incomplete";
    };

    el.sheetPages.appendChild(buildPageElements(hymn, urls, onLoad, onError));
    applyCenteredZoom(el.sheetViewport, el.sheetPages, el.zoomResetBtn, 1.0, false);

    if (state.isFullscreen) {
      el.fsPages.innerHTML = "";
      el.fsPages.appendChild(buildPageElements(hymn, urls));
      applyCenteredZoom(el.fsViewport, el.fsPages, el.fsZoomResetBtn, state.fsZoomLevel, true);
    }
  }

  function openFullscreen() {
    const hymn = state.hymnMap.get(state.selectedId);
    if (!hymn || !hymn.has_scan) return;

    state.isFullscreen = true;
    if (state.runner && el.setlistRunnerBar.parentElement !== el.fsOverlay) placeServiceControls(true);
    const showFsBook = shouldShowBookBadgeForHymn(hymn);
    el.fsBookBadge.textContent = hymn.bookCode || "PFTL";
    el.fsBookBadge.classList.toggle("hidden", !showFsBook);
    el.fsNumber.textContent = `#${hymn.number_str}`;
    el.fsTitle.textContent = hymn.title;

    // When advancing in fullscreen, renderSheetMusic has already built these pages.
    if (el.fsOverlay.classList.contains("hidden")) {
      const urls = state.highResLoaded || isHymnHighResCached(hymn) ? highResPages(hymn) : hymn.scan_urls;
      el.fsPages.innerHTML = "";
      el.fsPages.appendChild(buildPageElements(hymn, urls));
    }

    el.fsOverlay.classList.remove("hidden");
    el.fsViewport.scrollTop = 0;
    el.fsViewport.scrollLeft = 0;

    requestAnimationFrame(() => {
      applyCenteredZoom(el.fsViewport, el.fsPages, el.fsZoomResetBtn, 1.0, true);
    });
    syncWakeLock();
  }

  function closeFullscreen() {
    if (!state.isFullscreen) return;
    state.isFullscreen = false;
    if (state.runner) placeServiceControls(false);
    pitchPipe.stopSustained();
    pitchPipe.stopArpeggio();
    el.fsOverlay.classList.add("hidden");
    el.fsPages.innerHTML = "";
    syncWakeLock();
  }

  function renderMetadata(hymn) {
    el.detailAlsoIn.innerHTML = "";
    if (Array.isArray(hymn.also_in) && hymn.also_in.length > 0) {
      el.alsoInGroup.classList.remove("hidden");
      hymn.also_in.forEach((ref) => {
        const meta = HYMNALS[ref.book];
        if (!meta) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "meta-tag also-in-btn";
        btn.title = `Open #${ref.num} in ${meta.name}`;
        btn.textContent = `${meta.code} #${ref.num}`;
        btn.addEventListener("click", async () => {
          const selection = bookSelection;
          try {
            await loadBook(ref.book);
          } catch (_) {
            if (selection === bookSelection && state.selectedId === hymn.id) {
              showToast(`Couldn’t load ${meta.name}. Tap the link to retry.`);
            }
            return;
          }
          if (selection !== bookSelection) return;
          if (failedBooks.has(ref.book)) syncActiveBooks(ref.book);
          if (state.selectedId === hymn.id && btn.isConnected && el.songDetailPane.classList.contains("mobile-open")) {
            openSong(ref.id);
          }
        });
        el.detailAlsoIn.appendChild(btn);
      });
    } else {
      el.alsoInGroup.classList.add("hidden");
    }

    el.detailTopics.innerHTML = "";
    el.detailScriptures.innerHTML = "";

    if (hymn.topics.length > 0) {
      el.topicsGroup.classList.remove("hidden");
      hymn.topics.forEach((t) => {
        const span = document.createElement("span");
        span.className = "meta-tag";
        span.textContent = t;
        el.detailTopics.appendChild(span);
      });
    } else {
      el.topicsGroup.classList.add("hidden");
    }

    if (hymn.scriptures.length > 0) {
      el.scripturesGroup.classList.remove("hidden");
      const verCfg = BIBLE_TRANSLATIONS[normalizeBibleVersion(state.bibleVersion)] || BIBLE_TRANSLATIONS.KJV;
      const isInline = verCfg.mode === "inline";

      hymn.scriptures.forEach((s) => {
        if (isInline) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "meta-tag scripture-link";
          btn.title = `Read ${s} (${state.bibleVersion}) inline`;
          btn.textContent = s;
          btn.addEventListener("click", () => openScriptureInline(s, state.bibleVersion));
          el.detailScriptures.appendChild(btn);
        } else {
          const link = document.createElement("a");
          link.className = "meta-tag scripture-link";
          link.href = buildBibleComUrl(s, state.bibleVersion);
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.title = `Read ${s} (${state.bibleVersion}) on Bible.com`;

          const txt = document.createElement("span");
          txt.textContent = s;
          const arr = document.createElement("span");
          arr.className = "scripture-link-arrow";
          arr.setAttribute("aria-hidden", "true");
          arr.innerHTML = '<svg class="ext-link-icon" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><polyline points="15 3 21 3 21 9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><line x1="10" y1="14" x2="21" y2="3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

          link.appendChild(txt);
          link.appendChild(arr);
          el.detailScriptures.appendChild(link);
        }
      });
    } else {
      el.scripturesGroup.classList.add("hidden");
    }

    if (el.creditsGroup && el.detailCreditsList && el.detailCopyrightBadge) {
      el.detailCreditsList.innerHTML = "";

      const rows = [];
      if (hymn.author && hymn.author.trim()) rows.push(["Words", hymn.author.trim()]);
      if (hymn.composer && hymn.composer.trim()) rows.push(["Music", hymn.composer.trim()]);
      if (hymn.year && String(hymn.year).trim()) rows.push(["Year", String(hymn.year).trim()]);
      if (hymn.copyright_holder && hymn.copyright_holder.trim()) {
        rows.push(["Copyright", hymn.copyright_holder.trim()]);
      }
      if (hymn.ccli && String(hymn.ccli).trim()) rows.push(["CCLI", `#${String(hymn.ccli).trim()}`]);

      const status = String(hymn.copyright_status || "").toLowerCase();
      el.detailCopyrightBadge.classList.remove("is-pd", "is-copyrighted");
      if (status === "public_domain") {
        el.detailCopyrightBadge.textContent = "Public Domain";
        el.detailCopyrightBadge.classList.add("is-pd");
        el.detailCopyrightBadge.classList.remove("hidden");
      } else if (status === "copyrighted") {
        el.detailCopyrightBadge.textContent = "Copyrighted";
        el.detailCopyrightBadge.classList.add("is-copyrighted");
        el.detailCopyrightBadge.classList.remove("hidden");
      } else {
        el.detailCopyrightBadge.textContent = "";
        el.detailCopyrightBadge.classList.add("hidden");
      }

      if (rows.length > 0 || status === "public_domain" || status === "copyrighted") {
        rows.forEach(([label, val]) => {
          const dt = document.createElement("dt");
          dt.textContent = label;
          const dd = document.createElement("dd");
          dd.textContent = val;
          el.detailCreditsList.appendChild(dt);
          el.detailCreditsList.appendChild(dd);
        });
        el.creditsGroup.classList.remove("hidden");
      } else {
        el.creditsGroup.classList.add("hidden");
      }
    }
    renderPublicDomainLyrics(hymn);
  }

  // =========================================================================
  // Backup & Restore (JSON — includes Setlists & History)
  // =========================================================================
  function showBackupStatus(msg) {
    el.backupStatusMsg.textContent = msg;
    el.backupStatusMsg.classList.remove("hidden");
  }

  function notifyCloudDataChanged() {
    if (window.SongLeaderCloud && typeof window.SongLeaderCloud.notifyDataChanged === "function") {
      window.SongLeaderCloud.notifyDataChanged();
    }
  }

  function buildBackupPayload() {
    return {
      app: "pftl-song-leader",
      version: 2,
      exportedAt: new Date().toISOString(),
      data: {
        favorites: Array.from(state.favorites),
        customTags: state.customTags,
        dontSing: state.dontSing,
        notes: state.notes,
        transpositions: state.transpositions,
        manualKeys: state.manualKeys,
        startNotes: state.startNotes,
        startNoteDisplay: state.startNoteDisplay,
        keepAwake: state.keepAwake,
        setlists: state.setlists,
        history: state.history,
        showSupplement: state.showSupplement,
        darkMode: state.darkMode,
        readability: state.readability,
        bibleVersion: state.bibleVersion,
        uiLanguage: state.uiLanguage,
        primaryHymnal: state.primaryHymnal,
        multiBookMode: state.multiBookMode,
        enabledHymnals: state.enabledHymnals,
        worshipElementsEnabled: state.worshipElementsEnabled,
        customSongRoles: state.customSongRoles,
        hiddenDefaultRoles: state.hiddenDefaultRoles,
        hideSearchFooter: state.hideSearchFooter,
        hideDontSing: state.hideDontSing,
        hideTopicFilters: state.hideTopicFilters,
        quickBuildTemplate: state.quickBuildTemplate,
      },
    };
  }

  function applyBackupData(d, options = {}) {
    const shouldNotifyCloud = options.notifyCloud !== false;
    if (!d || typeof d !== "object") throw new Error("Invalid backup structure");

    if (typeof d.hideSearchFooter === "boolean") {
             state.hideSearchFooter = d.hideSearchFooter;
             libraryStorage.setItem(STORAGE_KEYS.HIDE_SEARCH_FOOTER, String(state.hideSearchFooter));
             applySearchFooterVisibility();
           }
    if (typeof d.hideDontSing === "boolean") {
      state.hideDontSing = d.hideDontSing;
      libraryStorage.setItem(STORAGE_KEYS.HIDE_DONT_SING, String(state.hideDontSing));
      if (el.hideDontSingToggle) el.hideDontSingToggle.checked = state.hideDontSing;
    }
    if (typeof d.hideTopicFilters === "boolean") {
      state.hideTopicFilters = d.hideTopicFilters;
      libraryStorage.setItem(STORAGE_KEYS.HIDE_TOPIC_FILTERS, String(state.hideTopicFilters));
      applyHideTopicFilters();
    }

    if (Array.isArray(d.favorites)) {
      state.favorites = new Set(d.favorites.map(String));
      saveJSON(STORAGE_KEYS.FAVORITES, Array.from(state.favorites));
    }
    if (d.customTags && typeof d.customTags === "object") {
      state.customTags = d.customTags;
      saveJSON(STORAGE_KEYS.CUSTOM_TAGS, state.customTags);
    }
    if (d.dontSing && typeof d.dontSing === "object") {
      state.dontSing = d.dontSing;
      saveJSON(STORAGE_KEYS.DONT_SING, state.dontSing);
    }
    if (d.notes && typeof d.notes === "object") {
      state.notes = d.notes;
      saveJSON(STORAGE_KEYS.NOTES, state.notes);
    }
    if (d.transpositions && typeof d.transpositions === "object") {
      state.transpositions = d.transpositions;
      saveJSON(STORAGE_KEYS.TRANSPOSITIONS, state.transpositions);
    }
    if (d.manualKeys && typeof d.manualKeys === "object") {
      state.manualKeys = d.manualKeys;
      saveJSON(STORAGE_KEYS.MANUAL_KEYS, state.manualKeys);
    }
    if (d.startNotes && typeof d.startNotes === "object") {
      state.startNotes = d.startNotes;
      saveJSON(STORAGE_KEYS.START_NOTES, state.startNotes);
    }
    if (typeof d.keepAwake === "boolean") {
      state.keepAwake = d.keepAwake;
      if (el.wakeLockToggle) el.wakeLockToggle.checked = state.keepAwake;
      libraryStorage.setItem(STORAGE_KEYS.WAKE_LOCK, String(state.keepAwake));
    }
    if (Array.isArray(d.setlists)) {
      state.setlists = d.setlists;
      saveJSON(STORAGE_KEYS.SETLISTS, state.setlists);
    }
    if (Array.isArray(d.history)) {
      state.history = d.history;
      saveJSON(STORAGE_KEYS.HISTORY, state.history);
    }
    if (typeof d.showSupplement === "boolean") {
      state.showSupplement = d.showSupplement;
      if (el.showSupplementToggle) el.showSupplementToggle.checked = state.showSupplement;
      libraryStorage.setItem(STORAGE_KEYS.SHOW_SUPPLEMENT, String(state.showSupplement));
    }
    if (typeof d.hideDontSing === "boolean") {
             state.hideDontSing = d.hideDontSing;
             libraryStorage.setItem(STORAGE_KEYS.HIDE_DONT_SING, String(state.hideDontSing));
             if (el.hideDontSingToggle) el.hideDontSingToggle.checked = state.hideDontSing;
          }
    if (typeof d.darkMode === "boolean") {
      state.darkMode = d.darkMode;
      libraryStorage.setItem(STORAGE_KEYS.DARK_MODE, String(state.darkMode));
      applyTheme();
    }
    if (d.readability === "large" || d.readability === "small") {
      state.readability = d.readability;
      libraryStorage.setItem(STORAGE_KEYS.READABILITY, state.readability);
      applyReadability();
    }
    if (d.startNoteDisplay === "numbers" || d.startNoteDisplay === "solfege") {
      state.startNoteDisplay = d.startNoteDisplay;
      if (el.startNoteDisplaySelect) el.startNoteDisplaySelect.value = state.startNoteDisplay;
      libraryStorage.setItem(STORAGE_KEYS.START_NOTE_DISPLAY, state.startNoteDisplay);
    }
    if (typeof d.bibleVersion === "string" && d.bibleVersion.trim()) {
      state.bibleVersion = normalizeBibleVersion(d.bibleVersion);
      if (el.bibleVersionSelect) el.bibleVersionSelect.value = state.bibleVersion;
      libraryStorage.setItem(STORAGE_KEYS.BIBLE_VERSION, state.bibleVersion);
    }
    if (d.uiLanguage === "en" || d.uiLanguage === "es") {
      state.uiLanguage = d.uiLanguage;
      saveJSON(STORAGE_KEYS.UI_LANGUAGE, state.uiLanguage);
    }
    if (typeof d.primaryHymnal === "string" && HYMNALS[d.primaryHymnal]) {
      state.primaryHymnal = d.primaryHymnal;
      libraryStorage.setItem(STORAGE_KEYS.PRIMARY_HYMNAL, state.primaryHymnal);
    }
    if (typeof d.multiBookMode === "boolean") {
      state.multiBookMode = d.multiBookMode;
      libraryStorage.setItem(STORAGE_KEYS.MULTI_BOOK, String(state.multiBookMode));
    }
    if (Array.isArray(d.enabledHymnals) && d.enabledHymnals.length > 0) {
      state.enabledHymnals = d.enabledHymnals.filter((id) => Boolean(HYMNALS[id]));
      saveJSON(STORAGE_KEYS.ENABLED_HYMNALS, state.enabledHymnals);
    }
    if (typeof d.worshipElementsEnabled === "boolean") {
      state.worshipElementsEnabled = d.worshipElementsEnabled;
      libraryStorage.setItem(STORAGE_KEYS.WORSHIP_ELEMENTS_ENABLED, String(state.worshipElementsEnabled));
    }
    if (Array.isArray(d.customSongRoles)) {
      state.customSongRoles = d.customSongRoles.filter((r) => typeof r === "string" && r.trim()).slice(0, MAX_CUSTOM_ROLES);
      saveJSON(STORAGE_KEYS.CUSTOM_SONG_ROLES, state.customSongRoles);
    }
    if (Array.isArray(d.hiddenDefaultRoles)) {
      state.hiddenDefaultRoles = d.hiddenDefaultRoles.filter((r) => typeof r === "string");
      saveJSON(STORAGE_KEYS.HIDDEN_DEFAULT_ROLES, state.hiddenDefaultRoles);
    }
    if (Array.isArray(d.quickBuildTemplate) && d.quickBuildTemplate.length > 0) {
               state.quickBuildTemplate = d.quickBuildTemplate.filter((r) => typeof r === "string" && r.trim());
               saveJSON(STORAGE_KEYS.QUICK_BUILD_TEMPLATE, state.quickBuildTemplate);
           }
    syncRoleDropdowns();
    syncSetlistFooterElementsUI();

    rebuildLastSungMap();
    updateHeaderSubtitle();
    refreshTagSelectorsAndStats();
    renderHymnList();
    renderSetlistsHome();
    renderHistoryTab();
    if (state.activeSetlistId) renderSetlistEditor();
    if (state.selectedId && state.hymnMap.has(state.selectedId)) {
      renderPersonalUI(state.hymnMap.get(state.selectedId));
      updatePitchUI();
    }

    if (shouldNotifyCloud) {
      notifyCloudDataChanged();
    }
  }

  function showImportFavStatus(msg) {
    if (!el.importFavStatus) return;
    el.importFavStatus.textContent = msg;
    el.importFavStatus.classList.remove("hidden");
  }

  function resolveHymnFromToken(rawToken) {
    const cleaned = String(rawToken || "").trim().replace(/^["']+|["']+$/g, "");
    if (!cleaned) return null;

    // Support explicit book:number tokens like "pftl:12" or "ss:274A"
    const colonIdx = cleaned.indexOf(":");
    if (colonIdx > 0) {
      const prefix = cleaned.slice(0, colonIdx).trim().toLowerCase();
      const numPart = cleaned.slice(colonIdx + 1).trim().toLowerCase();
      if (HYMNALS[prefix] && numPart) {
        const bookList = state.bookCache.get(prefix) || [];
        const byId = bookList.find((h) => String(h.id).toLowerCase() === cleaned.toLowerCase());
        if (byId) return byId;
        const byNum = bookList.find((h) => h._numStr === numPart);
        if (byNum) return byNum;
      }
    }

    const tokenLower = cleaned.toLowerCase().replace(/^#/, "");
    const activeIds = getActiveBookIds();
    const candidatePool = isMultiBookActive()
      ? state.hymns.filter((h) => activeIds.includes(h.bookId))
      : (state.bookCache.get(state.primaryHymnal) || state.hymns);

    const exact = candidatePool.find((h) => h._numStr === tokenLower);
    if (exact) return exact;

    if (/^\d+$/.test(tokenLower)) {
      const parsedNum = String(parseInt(tokenLower, 10));
      const numMatch = candidatePool.find((h) => h._numStr === parsedNum);
      if (numMatch) return numMatch;
    }

    return null;
  }

  function importFavoritesFromRawText(rawText) {
    // Split on commas, semicolons, newlines, or whitespace
    const tokens = String(rawText || "")
      .split(/[\s,;]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    if (tokens.length === 0) {
      showImportFavStatus("Enter or upload at least one hymn number to import.");
      return;
    }

    let addedCount = 0;
    let alreadyFavCount = 0;
    const unmatched = [];

    tokens.forEach((tok) => {
      const hymn = resolveHymnFromToken(tok);
      if (!hymn) {
        unmatched.push(tok);
        return;
      }
      if (state.favorites.has(hymn.id)) {
        alreadyFavCount++;
      } else {
        state.favorites.add(hymn.id);
        addedCount++;
      }
    });

    if (addedCount > 0) {
      saveJSON(STORAGE_KEYS.FAVORITES, Array.from(state.favorites));
      notifyCloudDataChanged();
      refreshTagSelectorsAndStats();
      renderHymnList();
      if (state.selectedId && state.hymnMap.has(state.selectedId)) {
        renderPersonalUI(state.hymnMap.get(state.selectedId));
      }
    }

    const summaryParts = [`Added ${addedCount} favorite${addedCount === 1 ? "" : "s"}`];
    if (alreadyFavCount > 0) summaryParts.push(`${alreadyFavCount} already favorited`);
    if (unmatched.length > 0) {
      const shown = unmatched.slice(0, 8).join(", ");
      const extra = unmatched.length > 8 ? ` (+${unmatched.length - 8} more)` : "";
      summaryParts.push(`not found: ${shown}${extra}`);
    }
    showImportFavStatus(summaryParts.join(" · ") + ".");
  }

  function exportBackup() {
    const payload = buildBackupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const dateStr = getTodayISO();
    const a = document.createElement("a");
    a.href = url;
    a.download = `pftl_backup_${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    showBackupStatus(`Exported backup to pftl_backup_${dateStr}.json`);
  }

  // A slow read from a file provider must not restore data after a reset.
  let resetVersion = 0;
  function importBackupFile(file) {
    const requestedAt = resetVersion;
    const reader = new FileReader();
    reader.onload = () => {
      if (requestedAt !== resetVersion) return;
      try {
        const parsed = JSON.parse(String(reader.result));
        const wrapped = parsed && Object.hasOwn(parsed, "data");
        if (wrapped && ((parsed.app && parsed.app !== "pftl-song-leader") ||
            (parsed.version != null && ![1, 2].includes(parsed.version)))) {
          throw new Error("This backup needs a different version of Song Leader.");
        }
        const raw = wrapped ? parsed.data : parsed;
        if (!raw || !Object.keys(raw).length) throw new Error("Empty backup");
        const before = buildBackupPayload().data;
        const d = window.SongLeaderMerge.normalize(raw, before);
        // File imports preserve the last sync ancestor. Notify only after
        // the entire restore has been saved, including settings and notes.
        profiles.batch(profiles.checkpoint(),
          () => applyBackupData(d, { notifyCloud: false }),
          () => applyBackupData(before, { notifyCloud: false }));
        notifyCloudDataChanged();
        syncActiveBooks();
        showBackupStatus("Backup restored successfully!");
      } catch (err) {
        showBackupStatus("Import failed: " + (err.name === "QuotaExceededError"
          ? "Storage is full. Keep your backup file and free space before retrying."
          : err.message));
      }
    };
    reader.readAsText(file);
  }

  function resetAllPersonalData() {
    if (window.SongLeaderCloud?.syncInProgress?.()) {
      showBackupStatus("Wait for the current cloud check to finish, then try the local reset again.");
      return;
    }
    const extra = profiles.recovery() || profiles.pendingRecovery()
      ? " This also removes previous and interrupted recovery copies. They are separate from Export Backup. Cancel and reopen online to export those copies first."
      : "";
    if (!window.confirm("Reset personal data for this library on this device? This clears favorites, tags, Don't Sing flags, notes, keys, starting notes, songlists, history, roles and the custom template. Display and hymnal preferences stay. Cloud data stays intact and automatic backup pauses for this account." + extra)) return;

    const defaults = window.SongLeaderPlan.defaults;
    const values = { [STORAGE_KEYS.WORSHIP_ELEMENTS_ENABLED]: "false" };
    const cleared = {};
    for (const field of ["FAVORITES", "CUSTOM_TAGS", "DONT_SING", "NOTES",
      "TRANSPOSITIONS", "MANUAL_KEYS", "START_NOTES", "SETLISTS", "HISTORY",
      "CUSTOM_SONG_ROLES", "HIDDEN_DEFAULT_ROLES", "QUICK_BUILD_TEMPLATE"]) {
      const key = STORAGE_KEYS[field];
      const name = storedFields[key];
      values[key] = JSON.stringify(defaults[name]);
      cleared[name] = JSON.parse(values[key]);
    }
    try {
      profiles.resetPersonalData(values);
    } catch {
      showBackupStatus("Reset could not finish. Check browser storage and any warning before retrying.");
      return;
    }
    resetVersion += 1;
    if (el.importFavText) el.importFavText.value = "";
    if (el.importFavStatus) {
      el.importFavStatus.textContent = "";
      el.importFavStatus.classList.add("hidden");
    }
    window.SongLeaderCloud?.onLocalReset?.();
    Object.assign(state, cleared, {
      favorites: new Set(), activeSetlistId: null, worshipElementsEnabled: false,
    });
    exitRunner();
    syncRoleDropdowns();
    syncSetlistFooterElementsUI();

    rebuildLastSungMap();
    refreshTagSelectorsAndStats();
    renderHymnList();
    closeSetlistEditor();
    renderHistoryTab();
    if (state.selectedId && state.hymnMap.has(state.selectedId)) {
      renderPersonalUI(state.hymnMap.get(state.selectedId));
      updatePitchUI();
    }
    showBackupStatus(profiles.current() ? "Personal data reset on this device." : "Reset incomplete. Check browser storage.");
  }

  // =========================================================================
  // Pitch Pipe UI & Transposition Logic
  // =========================================================================
  function getActivePitchInfo() {
    const hymn = state.hymnMap.get(state.selectedId);
    const listedParsed = hymn ? parseKeyString(hymn.key) : null;
    const savedManualStr = hymn ? (state.manualKeys[hymn.id] || "") : "";
    const savedManualParsed = parseKeyString(savedManualStr);
    const base = listedParsed || savedManualParsed || parseKeyString(state.manualKey) || { semitone: 0, isMinor: false };
    const shift = hymn ? (state.transpositions[hymn.id] || 0) : 0;
    const transposedSemitone = ((base.semitone + shift) % 12 + 12) % 12;
    const noteName = SEMITONE_TO_NAME[transposedSemitone];

    return {
      hasListedKey: Boolean(listedParsed),
      hasSavedManualKey: Boolean(savedManualParsed),
      savedManualKey: savedManualStr,
      semitone: transposedSemitone,
      noteName,
      isMinor: base.isMinor,
      displayKey: base.isMinor ? `${noteName} Min` : noteName,
      shift,
    };
  }

  function updatePitchUI() {
    const info = getActivePitchInfo();

    el.manualKeyWrap.classList.toggle("hidden", info.hasListedKey);
    if (!info.hasListedKey && el.manualKeySelect) {
      el.manualKeySelect.value = info.hasSavedManualKey ? info.savedManualKey : "";
    }

let subLabel = "";
    if (!info.hasListedKey) {
      if (info.shift !== 0) {
        subLabel = info.shift > 0 ? `+${info.shift}` : `${info.shift}`;
      } else {
        subLabel = info.hasSavedManualKey ? "Saved" : "Manual";
      }
    } else if (info.shift !== 0) {
      subLabel = info.shift > 0 ? `+${info.shift}` : `${info.shift}`;
    }

    el.holdPitchKey.textContent = info.displayKey;
    el.holdPitchSub.textContent = subLabel;
    el.holdPitchSub.classList.toggle("hidden", !subLabel);

    el.fsPitchKey.textContent = info.displayKey;
    el.fsPitchSub.textContent = subLabel;
    el.fsPitchSub.classList.toggle("hidden", !subLabel);

    el.stepButtons.forEach((btn) => {
      const val = Number(btn.dataset.shift);
      btn.classList.toggle("active", val === info.shift);
    });

    const currentHymn = state.selectedId ? state.hymnMap.get(state.selectedId) : null;
    const snKey = state.selectedId ? (state.startNotes[state.selectedId] || (currentHymn && currentHymn.start_note) || "") : "";
    const snDef = START_NOTE_DEFS[snKey];
    [el.startNoteBtn, el.fsStartNoteBtn].forEach((btn) => {
      if (!btn) return;
      if (snDef) {
        const snLabel = state.startNoteDisplay === "numbers" ? snDef.numLabel : snDef.label;
        btn.textContent = `♪ ${snLabel}`;
        btn.classList.remove("hidden");
      } else {
        btn.classList.add("hidden");
      }
    });
  }
  const CHROMATIC_PIPE_NOTES = [
    { label: "C",   display: "C",       sub: "Low C",   semitone: 0,  octaveOffset: 0, accidental: false },
    { label: "♯|♭", display: "C♯ / D♭", sub: "",        semitone: 1,  octaveOffset: 0, accidental: true },
    { label: "D",   display: "D",       sub: "Natural", semitone: 2,  octaveOffset: 0, accidental: false },
    { label: "♯|♭", display: "D♯ / E♭", sub: "",        semitone: 3,  octaveOffset: 0, accidental: true },
    { label: "E",   display: "E",       sub: "Natural", semitone: 4,  octaveOffset: 0, accidental: false },
    { label: "F",   display: "F",       sub: "Natural", semitone: 5,  octaveOffset: 0, accidental: false },
    { label: "♯|♭", display: "F♯ / G♭", sub: "",        semitone: 6,  octaveOffset: 0, accidental: true },
    { label: "G",   display: "G",       sub: "Natural", semitone: 7,  octaveOffset: 0, accidental: false },
    { label: "♯|♭", display: "G♯ / A♭", sub: "",        semitone: 8,  octaveOffset: 0, accidental: true },
    { label: "A",   display: "A",       sub: "Natural", semitone: 9,  octaveOffset: 0, accidental: false },
    { label: "♯|♭", display: "A♯ / B♭", sub: "",        semitone: 10, octaveOffset: 0, accidental: true },
    { label: "B",   display: "B",       sub: "Natural", semitone: 11, octaveOffset: 0, accidental: false },
    { label: "C'",  display: "C'",      sub: "High C",  semitone: 0,  octaveOffset: 1, accidental: false },
  ];

  function buildPitchPipeDial() {
    if (!el.masterKeyDial || el.masterKeyDial.dataset.built === "true") return;
    el.masterKeyDial.dataset.built = "true";

    const total = CHROMATIC_PIPE_NOTES.length;
    const centerPct = 50;
    const radiusPct = 39.5;
    const stepDeg = 360 / total;
    // Split 12 o'clock (-90 deg) evenly between High C' (left) and Low C (right)
    const startAngleDeg = -90 + stepDeg / 2;

    CHROMATIC_PIPE_NOTES.forEach((note, idx) => {
      const angleRad = ((startAngleDeg + idx * stepDeg) * Math.PI) / 180;
      const left = centerPct + radiusPct * Math.cos(angleRad);
      const top = centerPct + radiusPct * Math.sin(angleRad);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mk-note-btn" + (note.accidental ? " is-accidental" : "");
      btn.style.left = `${left.toFixed(2)}%`;
      btn.style.top = `${top.toFixed(2)}%`;
      btn.setAttribute("aria-label", note.display);

      if (note.accidental) {
        btn.innerHTML = `<span class="mk-acc-split"><span>♯</span><span class="mk-acc-divider"></span><span>♭</span></span>`;
      } else {
        btn.textContent = note.label;
      }

      const startNote = (e) => {
        e.preventDefault();
        el.masterKeyDial.querySelectorAll(".mk-note-btn.is-playing").forEach((b) => b.classList.remove("is-playing"));
        btn.classList.add("is-playing");
        if (el.pitchPipeActiveNote) el.pitchPipeActiveNote.textContent = note.display;
        if (el.pitchPipeActiveSub) el.pitchPipeActiveSub.textContent = note.sub;
        pitchPipe.startSustained(note.semitone, note.octaveOffset);
      };

      const stopNote = () => {
        if (!btn.classList.contains("is-playing")) return;
        btn.classList.remove("is-playing");
        pitchPipe.stopSustained();
      };

      btn.addEventListener("pointerdown", startNote);
      btn.addEventListener("pointerup", stopNote);
      btn.addEventListener("pointercancel", stopNote);
      btn.addEventListener("pointerleave", stopNote);
      btn.addEventListener("contextmenu", (e) => e.preventDefault());
      window.addEventListener("pointerup", stopNote);

      el.masterKeyDial.appendChild(btn);
    });
  }

  function openPitchPipeModal() {
    if (!el.pitchPipeModal) return;
    buildPitchPipeDial();
    pitchPipe.stopSustained();
    pitchPipe.stopArpeggio();
    if (el.pitchPipeActiveNote) el.pitchPipeActiveNote.textContent = "—";
    if (el.pitchPipeActiveSub) el.pitchPipeActiveSub.textContent = "Hold any note";
    el.pitchPipeModal.classList.remove("hidden");
  }

  function closePitchPipeModal() {
    if (!el.pitchPipeModal) return;
    pitchPipe.stopSustained();
    el.masterKeyDial?.querySelectorAll(".mk-note-btn.is-playing").forEach((b) => b.classList.remove("is-playing"));
    el.pitchPipeModal.classList.add("hidden");
  }

  // =========================================================================
  // Quick-Jump Modal
  // =========================================================================
  function openQuickJump() {
    el.quickJumpError.classList.add("hidden");
    el.quickJumpChoices.classList.add("hidden");
    el.quickJumpChoices.innerHTML = "";
    el.quickJumpInput.value = "";
    el.quickJumpModal.classList.remove("hidden");
    setTimeout(() => el.quickJumpInput.focus(), 40);
  }

  function closeQuickJump() {
    el.quickJumpModal.classList.add("hidden");
  }

  function handleQuickJumpSubmit(e) {
    e.preventDefault();
    const raw = normalizeHymnQuery(el.quickJumpInput.value);
    if (!raw) return;

    el.quickJumpError.classList.add("hidden");
    el.quickJumpChoices.classList.add("hidden");
    el.quickJumpChoices.innerHTML = "";

    const rawLower = raw.toLowerCase();
    const normNum = String(parseInt(raw, 10));
    const activeIds = getActiveBookIds();

    const matches = state.hymns.filter((h) => {
      if (!activeIds.includes(h.bookId)) return false;
      return h._numStr === rawLower || (normNum !== "NaN" && h._numStr === normNum);
    });

    if (matches.length === 0) {
      const scopeName = isMultiBookActive() ? "your enabled hymnals" : (HYMNALS[state.primaryHymnal]?.name || "the hymnal");
      el.quickJumpError.textContent = `Hymn #${raw} was not found in ${scopeName}.`;
      el.quickJumpError.classList.remove("hidden");
      return;
    }

    if (matches.length === 1) {
      closeQuickJump();
      switchTab("hymnal");
      openSong(matches[0].id);
      return;
    }

    // Multiple books contain this number — show quick picker
    matches.forEach((h) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "qj-choice-btn";

      const badge = document.createElement("span");
      badge.className = "book-badge";
      badge.textContent = h.bookCode;

      const title = document.createElement("span");
      title.className = "qj-choice-title";
      title.textContent = `#${h.number_str} · ${h.title}`;

      btn.appendChild(badge);
      btn.appendChild(title);
      btn.addEventListener("click", () => {
        closeQuickJump();
        switchTab("hymnal");
        openSong(h.id);
      });
      el.quickJumpChoices.appendChild(btn);
    });
    el.quickJumpChoices.classList.remove("hidden");
  }

  // =========================================================================
  // Navigation
  // =========================================================================
  function switchTab(tabName) {
    state.activeTab = tabName;
    el.navItems.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    Object.entries(el.tabPanes).forEach(([key, pane]) => {
      pane.classList.toggle("active-tab", key === tabName);
    });
    if (tabName === "settings") {
      refreshTagSelectorsAndStats();
    } else if (tabName === "setlists") {
      renderSetlistsHome();
      if (state.activeSetlistId) renderSetlistEditor();
    } else if (tabName === "history") {
      renderHistoryTab();
    }
  }

  // =========================================================================
  // Event Binding
  // =========================================================================
  function bindHoldButton(btn) {
    const startHold = (e) => {
      e.preventDefault();
      const info = getActivePitchInfo();
      btn.classList.add("playing");
      el.arpeggioBtn.classList.remove("playing");
      pitchPipe.startSustained(info.semitone);
    };

    const endHold = () => {
      if (!btn.classList.contains("playing")) return;
      btn.classList.remove("playing");
      pitchPipe.stopSustained();
    };

    btn.addEventListener("pointerdown", startHold);
    btn.addEventListener("pointerup", endHold);
    btn.addEventListener("pointercancel", endHold);
    btn.addEventListener("pointerleave", endHold);
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener("pointerup", endHold);
    window.addEventListener("blur", endHold);
  }

  function isAppInstalled() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

function setInstallStatus(msg) {
  if (el.installAppStatus) el.installAppStatus.textContent = msg;
}

function updateInstallUI() {
  if (!el.installAppBtn) return;
  if (isAppInstalled()) {
    el.installAppBtn.classList.add("hidden");
    setInstallStatus("Song Leader is already installed on this device.");
    return;
  }
  // Only show the button once the browser has actually offered the prompt.
  el.installAppBtn.classList.toggle("hidden", !deferredInstallPrompt);
}

async function promptInstall() {
  if (!deferredInstallPrompt) return;
  const evt = deferredInstallPrompt;
  deferredInstallPrompt = null; // a prompt can only be used once
  el.installAppBtn.classList.add("hidden");
  evt.prompt();
  const choice = await evt.userChoice;
  if (choice && choice.outcome === "accepted") {
    setInstallStatus("Thanks — Song Leader is installing.");
  } else {
    setInstallStatus("No problem — you can install anytime from Settings.");
  }
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); // hold Chrome's own mini-banner; we show our own button
  deferredInstallPrompt = e;
  updateInstallUI();
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  updateInstallUI();
});

  function bindEvents() {
    // Search & Filters
    el.lyricsSearchBtn.addEventListener("click", () => setLyricsSearch(!state.lyricsSearch));
    el.searchAlternativeBtn.addEventListener("click", () => {
      const retry = state.lyricsSearch && !pdLyricsCache;
      setLyricsSearch(retry || !state.lyricsSearch);
      el.lyricsSearchBtn.focus({ preventScroll: true });
    });
    el.searchInput.addEventListener("input", () => {
      clearLyricsRoute();
      state.searchQuery = el.searchInput.value;
      el.hymnList.scrollTop = 0;
      el.clearSearchBtn.classList.toggle("hidden", !state.searchQuery);
      renderHymnList();
    });

    [el.searchInput, el.historySearchInput, el.songPickerInput].forEach((inp) => {
      if (!inp) return;
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          inp.blur();
        }
      });
    });

    el.clearSearchBtn.addEventListener("click", () => {
      clearLyricsRoute();
      state.searchQuery = "";
      el.searchInput.value = "";
      el.clearSearchBtn.classList.add("hidden");
      renderHymnList();
      el.searchInput.focus();
    });

    el.topicTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const cat = tab.dataset.category;
        state.topicCategory = (cat !== "all" && state.topicCategory === cat) ? "all" : cat;
        el.topicTabs.forEach((t) => {
          const active = t.dataset.category === state.topicCategory;
          t.classList.toggle("active", active);
          t.setAttribute("aria-selected", String(active));
        });
        renderHymnList();
      });
    });

    el.favFilterBtn.addEventListener("click", () => {
      state.onlyFavorites = !state.onlyFavorites;
      el.favFilterBtn.classList.toggle("active", state.onlyFavorites);
      el.favFilterBtn.setAttribute("aria-pressed", String(state.onlyFavorites));
      renderHymnList();
    });

    el.scansFilterBtn.addEventListener("click", () => {
      state.onlyWithScans = !state.onlyWithScans;
      el.scansFilterBtn.classList.toggle("active", state.onlyWithScans);
      el.scansFilterBtn.setAttribute("aria-pressed", String(state.onlyWithScans));
      renderHymnList();
    });

    el.browseFiltersBtn.addEventListener("click", openBrowseModal);
    el.clearBrowseFilterBtn.addEventListener("click", clearBrowseFilters);
    el.closeBrowseModalBtn.addEventListener("click", closeBrowseModal);
    el.browseModal.addEventListener("click", (e) => {
      if (e.target === el.browseModal) closeBrowseModal();
    });
    el.browseTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        state.browseTab = tab.dataset.browseTab;
        el.browseSearchInput.value = "";
        renderBrowseModalContent();
      });
    });
    el.browseSearchInput.addEventListener("input", renderBrowseModalContent);

    el.tagFilterSelect.addEventListener("change", () => {
      state.activeCustomTag = el.tagFilterSelect.value;
      el.clearTagFilterBtn.classList.toggle("hidden", !state.activeCustomTag);
      renderHymnList();
    });

    el.clearTagFilterBtn.addEventListener("click", () => {
      state.activeCustomTag = "";
      el.tagFilterSelect.value = "";
      el.clearTagFilterBtn.classList.add("hidden");
      renderHymnList();
    });

    // Setlists Tab Events
    if (el.setlistSettingsBtn) {
      el.setlistSettingsBtn.addEventListener("click", openSetlistSettings);
    }
    if (el.backFromSetlistSettingsBtn) {
      el.backFromSetlistSettingsBtn.addEventListener("click", closeSetlistSettings);
    }
    if (el.enableWorshipElementsToggle) {
      el.enableWorshipElementsToggle.addEventListener("change", () => {
        state.worshipElementsEnabled = el.enableWorshipElementsToggle.checked;
        saveSetlistSettings();
      });
    }
    if (el.addCustomRoleForm) {
      el.addCustomRoleForm.addEventListener("submit", (e) => {
        e.preventDefault();
        if (state.customSongRoles.length >= MAX_CUSTOM_ROLES) {
          showCustomRoleError(`You can create up to ${MAX_CUSTOM_ROLES} custom song roles.`);
          return;
        }
        const check = validateCustomRoleName(el.newCustomRoleInput.value);
        if (!check.ok) {
          showCustomRoleError(check.error);
          return;
        }
        state.customSongRoles.push(check.value);
        el.newCustomRoleInput.value = "";
        showCustomRoleError("");
        saveSetlistSettings();
        renderSetlistSettings();
      });
    }
    if (el.addElementToSetlistBtn) {
      el.addElementToSetlistBtn.addEventListener("click", openElementPickerModal);
    }
    if (el.closeElementPickerBtn) {
      el.closeElementPickerBtn.addEventListener("click", closeElementPickerModal);
    }
    if (el.elementPickerModal) {
      el.elementPickerModal.addEventListener("click", (e) => {
        if (e.target === el.elementPickerModal) closeElementPickerModal();
      });
    }

    el.newSetlistBtn.addEventListener("click", () => {
      const sl = createSetlist("Sunday AM", getNextSundayISO());
      openSetlistEditor(sl.id);
    });

    el.setlistsList.addEventListener("click", (e) => {
      const card = e.target.closest(".setlist-card");
      if (!card) return;
      openSetlistEditor(card.dataset.setlistId);
    });

    el.backToSetlistsBtn.addEventListener("click", closeSetlistEditor);

    el.setlistNameInput.addEventListener("input", () => {
      const sl = getSetlistById(state.activeSetlistId);
      if (!sl) return;
      sl.name = el.setlistNameInput.value;
      saveSetlists();
      updateRunnerBar();
    });

    el.setlistDateInput.addEventListener("change", () => {
      const sl = getSetlistById(state.activeSetlistId);
      if (!sl) return;
      if (!el.setlistDateInput.reportValidity()) {
        el.setlistDateInput.value = sl.date;
        return;
      }
      sl.date = el.setlistDateInput.value;
      saveSetlists();
    });

    el.setlistNotesInput.addEventListener("input", () => {
      const sl = getSetlistById(state.activeSetlistId);
      if (!sl) return;
      sl.notes = el.setlistNotesInput.value;
      saveSetlists();
    });

    el.addSongToSetlistBtn.addEventListener("click", () => {
      if (state.worshipElementsEnabled) openSongPicker("setlist");
      else openElementPickerModal();
    });
    el.toggleElementsBtn.addEventListener("click", () => {
      setElementListExpanded(el.toggleElementsBtn.getAttribute("aria-expanded") !== "true");
    });
    el.pickSongFromAddBtn.addEventListener("click", () => {
      closeElementPickerModal();
      openSongPicker("setlist");
    });
    el.precacheHighResBtn.addEventListener("click", () => {
      if (state.activeSetlistId) precacheSetlistHighRes(state.activeSetlistId);
    });

    el.copySetlistBtn.addEventListener("click", () => {
      if (state.activeSetlistId) copySetlistToClipboard(state.activeSetlistId);
    });
    el.startPodiumBtn.addEventListener("click", () => {
      if (state.activeSetlistId) startPodiumAt(state.activeSetlistId, 0);
    });

    el.logSetlistSungBtn.addEventListener("click", () => {
      openFinishService(getSetlistById(state.activeSetlistId));
    });
    el.addFinishSongBtn.addEventListener("click", () => openSongPicker("finish"));
    el.finishSongList.addEventListener("change", updateReviewCount);
    el.saveFinishServiceBtn.addEventListener("click", saveFinishService);
    el.cancelFinishServiceBtn.addEventListener("click", closeFinishService);
    el.closeFinishServiceBtn.addEventListener("click", closeFinishService);
    el.finishServiceModal.addEventListener("click", (e) => {
      if (e.target === el.finishServiceModal) closeFinishService();
    });

    el.deleteSetlistBtn.addEventListener("click", () => {
      const sl = getSetlistById(state.activeSetlistId);
      if (!sl) return;
      if (!window.confirm(`Delete setlist "${sl.name || "Untitled Service"}"?`)) return;
      state.setlists = state.setlists.filter((s) => s.id !== sl.id);
      if (state.runner && state.runner.setlistId === sl.id) exitRunner();
      saveSetlists();
      closeSetlistEditor();
    });
	
	const toggleTunePlayPause = async () => {
      if (tpState.isPlaying) {
        pauseTunePlayback();
        return;
      }
      const ok = await loadTuneForCurrentSong();
      if (!ok) {
        showToast("Tune file not available offline yet.", 2000);
        return;
      }
      setPracticeOpen(true);
      startTunePlayback(tpState.offsetSec >= tpState.duration - 0.1 ? 0 : tpState.offsetSec);
    };

    if (el.detailPlayTuneBtn) {
      el.detailPlayTuneBtn.addEventListener("click", async () => {
        const isOpen = el.tunePlayerBar && !el.tunePlayerBar.classList.contains("hidden");
        if (!isOpen) {
          const ok = await loadTuneForCurrentSong();
          if (ok && el.tunePlayerBar) {
            setPracticeOpen(true);
          } else if (!ok) {
            showToast("Tune file not available offline yet.", 2000);
          }
        } else {
          stopTunePlayback();
          setPracticeOpen(false);
        }
      });
    }
	
    if (el.fsPlayTuneBtn) el.fsPlayTuneBtn.addEventListener("click", toggleTunePlayPause);
    if (el.tpPlayPauseBtn) el.tpPlayPauseBtn.addEventListener("click", toggleTunePlayPause);
    if (el.tpStopBtn) el.tpStopBtn.addEventListener("click", stopTunePlayback);
    if (el.tpCloseBtn) {
      el.tpCloseBtn.addEventListener("click", () => {
        stopTunePlayback();
        setPracticeOpen(false);
        el.detailPlayTuneBtn.focus({ preventScroll: true });
      });
    }
    if (el.tpScrubSlider) {
      el.tpScrubSlider.addEventListener("input", () => {
        const val = Number(el.tpScrubSlider.value) || 0;
        tpState.offsetSec = val;
        if (el.tpTimeLabel) el.tpTimeLabel.textContent = `${formatTuneTime(val)} / ${formatTuneTime(tpState.duration)}`;
        if (tpState.isPlaying) startTunePlayback(val);
      });
    }
    if (el.tpLoopBtn) {
      el.tpLoopBtn.addEventListener("click", () => {
        tpState.loop = !tpState.loop;
        syncTunePlayerUI();
      });
    }
    if (el.tpPartBtns) {
      el.tpPartBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
          const p = Number(btn.dataset.part);
          tpState.activePart = tpState.activePart === p ? null : p;
          reanchorTuneIfPlaying();
        });
      });
    }
    if (el.tpPartModeBtn) {
      el.tpPartModeBtn.addEventListener("click", () => {
        tpState.partMode = tpState.partMode === "focus" ? "solo" : "focus";
        reanchorTuneIfPlaying();
      });
    }
    if (el.tpVoiceBtn) {
      el.tpVoiceBtn.addEventListener("click", () => {
        tpState.voiceMode = "voice";
        reanchorTuneIfPlaying();
      });
    }
    if (el.tpToneBtn) {
      el.tpToneBtn.addEventListener("click", () => {
        tpState.voiceMode = "tone";
        reanchorTuneIfPlaying();
      });
    }
    const stepTempo = (delta) => {
      tpState.tempo = Math.max(0.75, Math.min(1.25, Math.round((tpState.tempo + delta) * 20) / 20));
      reanchorTuneIfPlaying();
    };
    if (el.tpTempoDownBtn) el.tpTempoDownBtn.addEventListener("click", () => stepTempo(-0.05));
    if (el.tpTempoUpBtn) el.tpTempoUpBtn.addEventListener("click", () => stepTempo(0.05));

    const stepTranspose = (delta) => {
      if (!state.selectedId) return;
      const cur = state.transpositions[state.selectedId] || 0;
      const next = Math.max(-2, Math.min(2, cur + delta));
      if (next === 0) delete state.transpositions[state.selectedId];
      else state.transpositions[state.selectedId] = next;
      saveJSON(STORAGE_KEYS.TRANSPOSITIONS, state.transpositions);
      notifyCloudDataChanged();
      updatePitchUI();
      if (state.activeSetlistId) renderSetlistEditor();
      reanchorTuneIfPlaying();
    };
    if (el.tpShiftDownBtn) el.tpShiftDownBtn.addEventListener("click", () => stepTranspose(-1));
    if (el.tpShiftUpBtn) el.tpShiftUpBtn.addEventListener("click", () => stepTranspose(1));

    if (el.openQuickBuildBtn) el.openQuickBuildBtn.addEventListener("click", openQuickBuildModal);
 if (el.closeQuickBuildBtn) el.closeQuickBuildBtn.addEventListener("click", closeQuickBuildModal);
 if (el.quickBuildModal) {
   el.quickBuildModal.addEventListener("click", (e) => {
     if (e.target === el.quickBuildModal) closeQuickBuildModal();
   });
 }
 if (el.qbSaveTemplateBtn) {
   el.qbSaveTemplateBtn.addEventListener("click", () => {
     const roles = state.qbSlots.map((s) => s.slot).filter(Boolean);
     if (roles.length === 0) return;
     state.quickBuildTemplate = roles;
     saveJSON(STORAGE_KEYS.QUICK_BUILD_TEMPLATE, state.quickBuildTemplate);
     notifyCloudDataChanged();
     showToast("Default Quick Build template saved!", 2000);
   });
 }
 if (el.qbAddSlotBtn) {
   el.qbAddSlotBtn.addEventListener("click", () => {
     const avail = getAvailableSongRoles();
     state.qbSlots.push({
       slot: avail[0] || "Other",
       hymnId: null,
       locked: false,
       candidates: [],
       candIndex: 0,
     });
     renderQuickBuildSlots();
   });
 }
 if (el.qbGenerateBtn) el.qbGenerateBtn.addEventListener("click", runQuickBuildGenerate);
 if (el.qbCreateSetlistBtn) {
   el.qbCreateSetlistBtn.addEventListener("click", () => {
     const filledItems = state.qbSlots
       .filter((s) => s.hymnId)
       .map((s) => ({ hymnId: String(s.hymnId), slot: s.slot }));
     if (filledItems.length === 0) {
       el.qbStatusMsg.textContent = "Fill or pick at least one song before creating a songlist.";
       el.qbStatusMsg.classList.remove("hidden");
       return;
     }
     if (!el.qbServiceDate.reportValidity()) return;
     const sl = createSetlist(el.qbServiceName.value, el.qbServiceDate.value);
     const notesParts = [];
     if (el.qbTopicSelect.value) notesParts.push(el.qbTopicSelect.value);
     if (el.qbKeywordsInput.value.trim()) notesParts.push(el.qbKeywordsInput.value.trim());
     sl.notes = notesParts.join(" · ");
     sl.items = filledItems;
     saveSetlists();
     closeQuickBuildModal();
     openSetlistEditor(sl.id);
   });
 }

    // Podium Runner Bar
    el.runnerPrevBtn.addEventListener("click", () => navigateHymnByOffset(-1));
    el.runnerNextBtn.addEventListener("click", () => {
      if (!state.runner) return;
      const sl = getSetlistById(state.runner.setlistId);
      if (!sl) return;
      if (state.runner.index === sl.items.length - 1) {
        closeFullscreen();
        openFinishService(sl);
      } else {
        navigateHymnByOffset(1);
      }
    });
    el.runnerCloseBtn.addEventListener("click", closeSongMobile);

    // History Tab Events
    el.logSongHistoryBtn.addEventListener("click", () => openSongPicker("history"));
    el.historySearchInput.addEventListener("input", () => {
      state.historyQuery = el.historySearchInput.value;
      renderHistoryTab();
    });

    // Song Detail Quick Actions (+ Setlist & Mark Sung)
    el.detailAddSetlistBtn.addEventListener("click", () => {
      if (state.selectedId) openAddToSetlistModal(state.selectedId);
    });

    el.detailMarkSungBtn.addEventListener("click", () => {
      if (state.selectedId) openMarkSungModal(state.selectedId);
    });

    if (el.detailListenBtn) {
      el.detailListenBtn.addEventListener("click", () => {
        if (!state.selectedId) return;
        const h = state.hymnMap.get(state.selectedId);
        if (h && h.youtube_url) openListenModal(h);
      });
    }
    if (el.closeListenModalBtn) el.closeListenModalBtn.addEventListener("click", closeListenModal);
    if (el.listenModal) {
      el.listenModal.addEventListener("click", (e) => {
        if (e.target === el.listenModal) closeListenModal();
      });
    }

    // Add to Setlist Modal
    el.targetSetlistSelect.addEventListener("change", () => {
      el.inlineNewSetlistFields.classList.toggle("hidden", el.targetSetlistSelect.value !== "__new__");
    });
    el.closeAddToSetlistBtn.addEventListener("click", closeAddToSetlistModal);
    el.cancelAddToSetlistBtn.addEventListener("click", closeAddToSetlistModal);
    el.addToSetlistModal.addEventListener("click", (e) => {
      if (e.target === el.addToSetlistModal) closeAddToSetlistModal();
    });
    el.addToSetlistForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!state.selectedId) return;
      let targetId = el.targetSetlistSelect.value;
      if (targetId === "__new__") {
        const sl = createSetlist(el.inlineSetlistName.value, el.inlineSetlistDate.value);
        targetId = sl.id;
      }
      const added = addHymnToSetlist(targetId, state.selectedId, el.targetSlotSelect.value);
      if (added) closeAddToSetlistModal();
    });

    // Song Picker Modal
    el.closeSongPickerBtn.addEventListener("click", closeSongPicker);
    el.songPickerModal.addEventListener("click", (e) => {
      if (e.target === el.songPickerModal) closeSongPicker();
    });
    el.songPickerInput.addEventListener("input", renderSongPickerResults);
    el.pickerDueOnly.addEventListener("change", renderSongPickerResults);

    // Mark as Sung Modal
    el.closeMarkSungBtn.addEventListener("click", closeMarkSungModal);
    el.cancelMarkSungBtn.addEventListener("click", closeMarkSungModal);
    el.markSungModal.addEventListener("click", (e) => {
      if (e.target === el.markSungModal) closeMarkSungModal();
    });
    el.markSungForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!markSungTargetId) return;
      logSongSung(markSungTargetId, el.markSungDateInput.value, el.markSungServiceInput.value);
      closeMarkSungModal();
    });

    // Settings: Hymnal Selection & Multi-Book Mode
    el.primaryHymnalSelect.addEventListener("change", () => {
      state.primaryHymnal = el.primaryHymnalSelect.value;
      try {
        libraryStorage.setItem(STORAGE_KEYS.PRIMARY_HYMNAL, state.primaryHymnal);
        notifyCloudDataChanged();
      } catch (_) {}
      syncActiveBooks();
    });

    el.multiBookToggle.addEventListener("change", () => {
      state.multiBookMode = el.multiBookToggle.checked;
      if (state.multiBookMode && (!Array.isArray(state.enabledHymnals) || state.enabledHymnals.length === 0)) {
        state.enabledHymnals = [state.primaryHymnal];
        saveJSON(STORAGE_KEYS.ENABLED_HYMNALS, state.enabledHymnals);
      }
      try {
        libraryStorage.setItem(STORAGE_KEYS.MULTI_BOOK, String(state.multiBookMode));
        notifyCloudDataChanged();
      } catch (_) {}
      syncActiveBooks();
    });

    el.multiBookCheckboxes.forEach((cb) => {
      cb.addEventListener("change", () => {
        const checked = el.multiBookCheckboxes.filter((c) => c.checked).map((c) => c.value);
        if (checked.length === 0) {
          // Keep at least one book enabled
          cb.checked = true;
          return;
        }
        state.enabledHymnals = checked;
        saveJSON(STORAGE_KEYS.ENABLED_HYMNALS, state.enabledHymnals);
        notifyCloudDataChanged();
        syncActiveBooks();
      });
    });

    el.bookFilterSelect.addEventListener("change", () => {
      state.activeBookFilter = el.bookFilterSelect.value;
      renderHymnList();
    });

    // Settings & Backup
    el.darkModeToggle.checked = state.darkMode;
    el.darkModeToggle.addEventListener("change", () => {
      state.darkMode = el.darkModeToggle.checked;
      try {
        libraryStorage.setItem(STORAGE_KEYS.DARK_MODE, String(state.darkMode));
        notifyCloudDataChanged();
      } catch (_) {}
      applyTheme();
    });

    if (el.wakeLockToggle) {
      el.wakeLockToggle.checked = state.keepAwake;
      el.wakeLockToggle.addEventListener("change", () => {
        state.keepAwake = el.wakeLockToggle.checked;
        try {
          libraryStorage.setItem(STORAGE_KEYS.WAKE_LOCK, String(state.keepAwake));
          notifyCloudDataChanged();
        } catch (_) {}
        syncWakeLock();
      });
    }
    document.addEventListener("visibilitychange", syncWakeLock);

    el.readabilitySelect.value = state.readability;
    el.readabilitySelect.addEventListener("change", () => {
      state.readability = el.readabilitySelect.value === "large" ? "large" : "small";
      try {
        libraryStorage.setItem(STORAGE_KEYS.READABILITY, state.readability);
        notifyCloudDataChanged();
      } catch (_) {}
      applyReadability();
      if (state.selectedId && !el.sheetPages.classList.contains("hidden")) {
        applyCenteredZoom(el.sheetViewport, el.sheetPages, el.zoomResetBtn, state.zoomLevel, false);
      }
    });

    if (el.startNoteDisplaySelect) {
      el.startNoteDisplaySelect.value = state.startNoteDisplay;
      el.startNoteDisplaySelect.addEventListener("change", () => {
        state.startNoteDisplay = el.startNoteDisplaySelect.value === "numbers" ? "numbers" : "solfege";
        try {
          libraryStorage.setItem(STORAGE_KEYS.START_NOTE_DISPLAY, state.startNoteDisplay);
          notifyCloudDataChanged();
        } catch (_) {}
        updatePitchUI();
      });
    }

    el.bibleVersionSelect.value = state.bibleVersion;
    el.bibleVersionSelect.addEventListener("change", () => {
      state.bibleVersion = normalizeBibleVersion(el.bibleVersionSelect.value);
      try {
        libraryStorage.setItem(STORAGE_KEYS.BIBLE_VERSION, state.bibleVersion);
        notifyCloudDataChanged();
      } catch (_) {}
      if (state.selectedId && state.hymnMap.has(state.selectedId)) {
        renderMetadata(state.hymnMap.get(state.selectedId));
      }
    });

    el.showSupplementToggle.checked = state.showSupplement;
    el.showSupplementToggle.addEventListener("change", () => {
      state.showSupplement = el.showSupplementToggle.checked;
      try {
        libraryStorage.setItem(STORAGE_KEYS.SHOW_SUPPLEMENT, String(state.showSupplement));
        notifyCloudDataChanged();
      } catch (_) {}
      updateHeaderSubtitle();
      renderHymnList();
      updateHymnNavButtons();
    });

    el.exportBackupBtn.addEventListener("click", exportBackup);
    el.importBackupInput.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) importBackupFile(file);
      e.target.value = "";
    });

    if (el.importFavTextBtn && el.importFavText) {
      el.importFavTextBtn.addEventListener("click", () => {
        importFavoritesFromRawText(el.importFavText.value);
      });
    }

    if (el.importFavCsvInput) {
      el.importFavCsvInput.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const requestedAt = resetVersion;
        const reader = new FileReader();
        reader.onload = () => {
          if (requestedAt !== resetVersion) return;
          const text = String(reader.result || "");
          if (el.importFavText) el.importFavText.value = text;
          importFavoritesFromRawText(text);
        };
        reader.readAsText(file);
        e.target.value = "";
      });
    }
    el.clearDataBtn.addEventListener("click", resetAllPersonalData);

    if (el.installAppBtn) el.installAppBtn.addEventListener("click", promptInstall);
    updateInstallUI(); // hides the button if already installed

    // List click delegation
    el.hymnList.addEventListener("click", (e) => {
      const row = e.target.closest(".hymn-row");
      if (!row) return;
      if (state.lyricsSearch) showLyricsReader(state.hymnMap.get(row.dataset.id));
      else openSong(row.dataset.id);
    });

    el.lyricsBackBtn.addEventListener("click", backFromSong);
    el.lyricsSongBtn.addEventListener("click", () => {
      if (!lyricsRoute) return;
      lyricsRoute.scrollTop = el.lyricsReaderBody.scrollTop;
      el.lyricsReader.classList.add("hidden");
      el.backToListBtn.classList.add("to-lyrics");
      el.backToListBtn.setAttribute("aria-label", "Back to lyrics");
      el.backToListBtn.querySelector("span").textContent = "Lyrics";
      openSong(lyricsRoute.id, { fromLyrics: true });
      el.backToListBtn.focus({ preventScroll: true });
    });

    // Detail Header: Back, Prev/Next Hymn, & Favorite
    el.backToListBtn.addEventListener("click", backFromSong);
    el.prevHymnBtn.addEventListener("click", () => navigateHymnByOffset(-1));
    el.nextHymnBtn.addEventListener("click", () => navigateHymnByOffset(1));
    el.fsPrevHymnBtn.addEventListener("click", () => navigateHymnByOffset(-1));
    el.fsNextHymnBtn.addEventListener("click", () => navigateHymnByOffset(1));
    el.detailFavBtn.addEventListener("click", () => {
      if (state.selectedId) toggleFavorite(state.selectedId);
    });

    // Personal Organization: Tags, Notes, Don't Sing
    el.addTagForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!state.selectedId) return;
      addCustomTag(state.selectedId, el.newTagInput.value);
      el.newTagInput.value = "";
    });

    el.startNoteSelect.addEventListener("change", () => {
      if (!state.selectedId) return;
      const val = el.startNoteSelect.value;
      if (val) state.startNotes[state.selectedId] = val;
      else delete state.startNotes[state.selectedId];
      saveJSON(STORAGE_KEYS.START_NOTES, state.startNotes);
      notifyCloudDataChanged();
      updatePitchUI();
    });

    el.songNotesInput.addEventListener("input", () => {
      if (!state.selectedId) return;
      const val = el.songNotesInput.value;
      if (val.trim()) {
        state.notes[state.selectedId] = val;
      } else {
        delete state.notes[state.selectedId];
      }
      saveJSON(STORAGE_KEYS.NOTES, state.notes);
      notifyCloudDataChanged();
      refreshTagSelectorsAndStats();
    });

    el.dontSingCheckbox.addEventListener("change", () => {
      if (!state.selectedId) return;
      if (el.dontSingCheckbox.checked) {
        state.dontSing[state.selectedId] = { reason: el.dontSingReasonInput.value.trim() };
        el.dontSingReasonInput.classList.remove("hidden");
        setTimeout(() => el.dontSingReasonInput.focus(), 30);
      } else {
        delete state.dontSing[state.selectedId];
        el.dontSingReasonInput.classList.add("hidden");
        el.dontSingReasonInput.value = "";
      }
      saveJSON(STORAGE_KEYS.DONT_SING, state.dontSing);
      notifyCloudDataChanged();
      renderPersonalUI(state.hymnMap.get(state.selectedId));
      refreshTagSelectorsAndStats();
      renderHymnList();
    });

    el.dontSingReasonInput.addEventListener("input", () => {
      if (!state.selectedId || !el.dontSingCheckbox.checked) return;
      state.dontSing[state.selectedId] = { reason: el.dontSingReasonInput.value.trim() };
      saveJSON(STORAGE_KEYS.DONT_SING, state.dontSing);
      notifyCloudDataChanged();
      el.dontSingBannerReason.textContent =
        el.dontSingReasonInput.value.trim() ? ` — ${el.dontSingReasonInput.value.trim()}` : "";
      renderHymnList();
    });

    // Sheet music zoom (50%..250% top-center anchored)
    el.zoomInBtn.addEventListener("click", () => {
      const next = getNextZoomStop(state.zoomLevel, 1);
      applyCenteredZoom(el.sheetViewport, el.sheetPages, el.zoomResetBtn, next, false);
    });
    el.zoomOutBtn.addEventListener("click", () => {
      const next = getNextZoomStop(state.zoomLevel, -1);
      applyCenteredZoom(el.sheetViewport, el.sheetPages, el.zoomResetBtn, next, false);
    });
    el.zoomResetBtn.addEventListener("click", () => {
      applyCenteredZoom(el.sheetViewport, el.sheetPages, el.zoomResetBtn, 1.0, false);
    });

    el.fsZoomInBtn.addEventListener("click", () => {
      const next = getNextZoomStop(state.fsZoomLevel, 1);
      applyCenteredZoom(el.fsViewport, el.fsPages, el.fsZoomResetBtn, next, true);
    });
    el.fsZoomOutBtn.addEventListener("click", () => {
      const next = getNextZoomStop(state.fsZoomLevel, -1);
      applyCenteredZoom(el.fsViewport, el.fsPages, el.fsZoomResetBtn, next, true);
    });
    el.fsZoomResetBtn.addEventListener("click", () => {
      applyCenteredZoom(el.fsViewport, el.fsPages, el.fsZoomResetBtn, 1.0, true);
    });

    window.addEventListener("resize", () => {
      fitBrandTitle();
      if (state.selectedId && !el.sheetPages.classList.contains("hidden")) {
        applyCenteredZoom(el.sheetViewport, el.sheetPages, el.zoomResetBtn, state.zoomLevel, false);
      }
      if (state.isFullscreen) {
        applyCenteredZoom(el.fsViewport, el.fsPages, el.fsZoomResetBtn, state.fsZoomLevel, true);
      }
    });

    enableDragPan(el.sheetViewport);
    enableDragPan(el.fsViewport);

    const triggerHighRes = () => {
      const hymn = state.hymnMap.get(state.selectedId);
      if (!hymn || state.highResLoaded) return;
      renderSheetMusic(hymn, true);
    };
    el.loadHighResBtn.addEventListener("click", triggerHighRes);
    el.fsHighResBtn.addEventListener("click", triggerHighRes);

    el.fullscreenBtn.addEventListener("click", openFullscreen);
    el.fsCloseBtn.addEventListener("click", closeFullscreen);

    // Transposition buttons
    el.stepButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state.selectedId) return;
        const shift = Number(btn.dataset.shift);
        if (shift === 0) {
          delete state.transpositions[state.selectedId];
        } else {
          state.transpositions[state.selectedId] = shift;
        }
        saveJSON(STORAGE_KEYS.TRANSPOSITIONS, state.transpositions);
        notifyCloudDataChanged();
        updatePitchUI();
        if (state.activeSetlistId) renderSetlistEditor();
      });
    });

    el.manualKeySelect.addEventListener("change", () => {
      const val = el.manualKeySelect.value;
      if (state.selectedId) {
        if (val) {
          state.manualKeys[state.selectedId] = val;
          state.manualKey = val;
        } else {
          delete state.manualKeys[state.selectedId];
        }
        saveJSON(STORAGE_KEYS.MANUAL_KEYS, state.manualKeys);
        notifyCloudDataChanged();
        const hymn = state.hymnMap.get(state.selectedId);
        if (hymn) {
          const baseKeyStr = getSongBaseKey(hymn);
          el.detailKeyBadge.textContent = baseKeyStr ? formatKeyBadge(baseKeyStr) : "No Key";
        }
        renderHymnList();
        if (state.activeSetlistId) renderSetlistEditor();
      } else if (val) {
        state.manualKey = val;
      }
      updatePitchUI();
    });

    bindHoldButton(el.holdPitchBtn);
    bindHoldButton(el.fsHoldPitchBtn);

    if (el.openPitchPipeBtn) {
      el.openPitchPipeBtn.addEventListener("click", openPitchPipeModal);
    }
    if (el.closePitchPipeModalBtn) {
      el.closePitchPipeModalBtn.addEventListener("click", closePitchPipeModal);
    }
    if (el.pitchPipeModal) {
      el.pitchPipeModal.addEventListener("click", (e) => {
        if (e.target === el.pitchPipeModal) closePitchPipeModal();
      });
    }

    const triggerArp = (btn) => {
      const info = getActivePitchInfo();
      btn.classList.add("playing");
      pitchPipe.playArpeggio(info.semitone, info.isMinor, () => {
        btn.classList.remove("playing");
      });
    };
    el.arpeggioBtn.addEventListener("click", () => triggerArp(el.arpeggioBtn));
    el.fsArpBtn.addEventListener("click", () => triggerArp(el.fsArpBtn));

    const triggerStartNote = (btn) => {
      if (!state.selectedId) return;
      const currentHymn = state.hymnMap.get(state.selectedId);
      const snKey = state.startNotes[state.selectedId] || (currentHymn && currentHymn.start_note) || "";
      const def = START_NOTE_DEFS[snKey];
      if (!def) return;
      const info = getActivePitchInfo();
      const offset = info.isMinor ? def.minorOffset : def.majorOffset;
      btn.classList.add("playing");
      pitchPipe.playStartNote(info.semitone, offset, () => {
        btn.classList.remove("playing");
      });
    };
    el.startNoteBtn.addEventListener("click", () => triggerStartNote(el.startNoteBtn));
    el.fsStartNoteBtn.addEventListener("click", () => triggerStartNote(el.fsStartNoteBtn));

    // Bottom Navigation
    el.navItems.forEach((item) => {
      item.addEventListener("click", () => {
        closeSongMobile();
        switchTab(item.dataset.tab);
      });
    });

    // Quick-Jump Modal
    el.quickJumpBtn.addEventListener("click", openQuickJump);
    el.closeQuickJumpBtn.addEventListener("click", closeQuickJump);
    el.cancelQuickJumpBtn.addEventListener("click", closeQuickJump);
    el.quickJumpForm.addEventListener("submit", handleQuickJumpSubmit);
    el.quickJumpModal.addEventListener("click", (e) => {
      if (e.target === el.quickJumpModal) closeQuickJump();
    });

    // Scripture Reader Modal
    el.closeScriptureModalBtn.addEventListener("click", closeScriptureModal);
    el.doneScriptureModalBtn.addEventListener("click", closeScriptureModal);
    el.scriptureModal.addEventListener("click", (e) => {
      if (e.target === el.scriptureModal) closeScriptureModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!el.browseModal.classList.contains("hidden")) closeBrowseModal();
        else if (!el.scriptureModal.classList.contains("hidden")) closeScriptureModal();
        else if (!el.quickJumpModal.classList.contains("hidden")) closeQuickJump();
        else if (!el.addToSetlistModal.classList.contains("hidden")) closeAddToSetlistModal();
        else if (!el.songPickerModal.classList.contains("hidden")) closeSongPicker();
        else if (serviceReview) closeFinishService();
        else if (!el.markSungModal.classList.contains("hidden")) closeMarkSungModal();
        else if (el.elementPickerModal && !el.elementPickerModal.classList.contains("hidden")) closeElementPickerModal();
        else if (el.listenModal && !el.listenModal.classList.contains("hidden")) closeListenModal();
        else if (state.isFullscreen) closeFullscreen();
        else if (el.pitchPipeModal && !el.pitchPipeModal.classList.contains("hidden")) closePitchPipeModal();
        else if (el.quickBuildModal && !el.quickBuildModal.classList.contains("hidden")) closeQuickBuildModal();
        else if (lyricsRoute) backFromSong();
      }
    });

    if (el.hideSearchFooterToggle) {
  el.hideSearchFooterToggle.checked = state.hideSearchFooter;
  el.hideSearchFooterToggle.addEventListener("change", () => {
    state.hideSearchFooter = el.hideSearchFooterToggle.checked;
    try {
      libraryStorage.setItem(STORAGE_KEYS.HIDE_SEARCH_FOOTER, String(state.hideSearchFooter));
    } catch (_) {}
    applySearchFooterVisibility();
    notifyCloudDataChanged();
  });
}
    if (el.hideSearchFooterBtn) {
      el.hideSearchFooterBtn.addEventListener("click", () => {
        state.hideSearchFooter = true;
        try {
          libraryStorage.setItem(STORAGE_KEYS.HIDE_SEARCH_FOOTER, "true");
        } catch (_) {}
        applySearchFooterVisibility();
        notifyCloudDataChanged();
        showToast("Footer hidden. Re-enable anytime in Settings.", 2400);
      });
    }
    if (el.hideDontSingToggle) {
      el.hideDontSingToggle.checked = state.hideDontSing;
      el.hideDontSingToggle.addEventListener("change", () => {
        state.hideDontSing = el.hideDontSingToggle.checked;
        try {
          libraryStorage.setItem(STORAGE_KEYS.HIDE_DONT_SING, String(state.hideDontSing));
        } catch (_) {}
        renderHymnList();
        updateHymnNavButtons();
        notifyCloudDataChanged();
      });
    }

       if (el.hideTopicFiltersToggle) {
      el.hideTopicFiltersToggle.checked = state.hideTopicFilters;
      el.hideTopicFiltersToggle.addEventListener("change", () => {
        state.hideTopicFilters = el.hideTopicFiltersToggle.checked;
        try {
          libraryStorage.setItem(STORAGE_KEYS.HIDE_TOPIC_FILTERS, String(state.hideTopicFilters));
        } catch (_) {}
        applyHideTopicFilters();
        renderHymnList();
        notifyCloudDataChanged();
      });
    }
  }

  // =========================================================================
  // Data Loading & Init
  // =========================================================================
  // =========================================================================
  // Native-Style Phone Back Navigation & Double-Back Exit Guard
  // =========================================================================
  let backGuardReady = false;
  let backGuardPushed = false;
  let exitGuardTimer = null;
  let toastTimer = null;

  function showToast(msg, durationMs = 2200) {
    if (!el.appToast) return;
    el.appToast.textContent = msg;
    el.appToast.classList.remove("hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.appToast.classList.add("hidden");
    }, durationMs);
  }

  function hideToast() {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (el.appToast) el.appToast.classList.add("hidden");
  }

  function armBackGuard() {
    if (backGuardPushed) return;
    try {
      if (!backGuardReady) {
        history.replaceState({ pftlRoot: true }, "");
        backGuardReady = true;
      }
      history.pushState({ pftlGuard: true }, "");
      backGuardPushed = true;
    } catch (_) {
      // Ignore if History API is restricted
    }
  }

  function cancelExitGuardAndRearm() {
    if (exitGuardTimer) {
      clearTimeout(exitGuardTimer);
      exitGuardTimer = null;
      hideToast();
      armBackGuard();
    }
  }

  function isMobileViewport() {
    return window.innerWidth < 860;
  }

  function setupBackNavigation() {
    // Arm the history guard on first user interaction (required by mobile browsers)
    const onFirstInteraction = () => {
      armBackGuard();
      window.removeEventListener("pointerdown", onFirstInteraction, true);
      window.removeEventListener("keydown", onFirstInteraction, true);
    };
    window.addEventListener("pointerdown", onFirstInteraction, true);
    window.addEventListener("keydown", onFirstInteraction, true);

    // If user interacts again while the "Press back again to exit" toast is active, re-arm
    window.addEventListener("pointerdown", () => {
      if (exitGuardTimer) cancelExitGuardAndRearm();
    }, true);

    window.addEventListener("popstate", () => {
      backGuardPushed = false;
      
	  const onboardingEl = document.getElementById("onboardingModal");
      if (onboardingEl && !onboardingEl.classList.contains("hidden")) {
        closeOnboardingModal();
        armBackGuard();
        return;
      }
	  
      // 1. Close any open modal first
      if (!el.browseModal.classList.contains("hidden")) {
        closeBrowseModal();
        armBackGuard();
        return;
      }
      if (!el.scriptureModal.classList.contains("hidden")) {
        closeScriptureModal();
        armBackGuard();
        return;
      }
      if (!el.quickJumpModal.classList.contains("hidden")) {
        closeQuickJump();
        armBackGuard();
        return;
      }
      if (!el.addToSetlistModal.classList.contains("hidden")) {
        closeAddToSetlistModal();
        armBackGuard();
        return;
      }
      if (!el.songPickerModal.classList.contains("hidden")) {
        closeSongPicker();
        armBackGuard();
        return;
      }
      if (serviceReview) {
        closeFinishService();
        armBackGuard();
        return;
      }
      if (!el.markSungModal.classList.contains("hidden")) {
        closeMarkSungModal();
        armBackGuard();
        return;
      }
      if (el.elementPickerModal && !el.elementPickerModal.classList.contains("hidden")) {
        closeElementPickerModal();
        armBackGuard();
        return;
      }
      if (el.listenModal && !el.listenModal.classList.contains("hidden")) {
        closeListenModal();
        armBackGuard();
        return;
      }
      if (el.pitchPipeModal && !el.pitchPipeModal.classList.contains("hidden")) {
                closePitchPipeModal();
                armBackGuard();
                return;
              }
      if (el.quickBuildModal && !el.quickBuildModal.classList.contains("hidden")) {
                            closeQuickBuildModal();
                           armBackGuard();
                           return;
                }

      // 2. Exit Fullscreen sheet music overlay
      if (state.isFullscreen) {
        closeFullscreen();
        armBackGuard();
        return;
      }

      // 3. Step back through a lyric result, or dismiss mobile Song Detail.
      if (lyricsRoute || (isMobileViewport() && el.songDetailPane.classList.contains("mobile-open"))) {
        backFromSong();
        armBackGuard();
        return;
      }

      // 4. Inside Setlist Settings or Setlist Editor -> go back to Setlists directory
      if (state.activeTab === "setlists" && state.setlistSettingsOpen) {
        closeSetlistSettings();
        armBackGuard();
        return;
      }
      if (state.activeTab === "setlists" && state.activeSetlistId) {
        closeSetlistEditor();
        armBackGuard();
        return;
      }

      // 5. On any secondary tab -> return to Hymnal home tab
      if (state.activeTab !== "hymnal") {
        switchTab("hymnal");
        armBackGuard();
        return;
      }

      // 6. Already at root Hymnal screen -> double-back to exit guard
      // Because we do NOT immediately re-push the guard state here,
      // pressing Back a second time within 2.2s will naturally exit the app.
      showToast("Press back again to exit", 2200);
      if (exitGuardTimer) clearTimeout(exitGuardTimer);
      exitGuardTimer = setTimeout(() => {
        exitGuardTimer = null;
        armBackGuard();
      }, 2200);
    });
  }

  function isFirstVisitUser() {
    try {
      if (libraryStorage.getItem(STORAGE_KEYS.ONBOARDED) === "true") return false;
      // Treat existing returning users (who already have any saved pftl_ settings/data) as onboarded
      for (let i = 0; i < libraryStorage.length; i++) {
        const k = libraryStorage.key(i);
        if (k && k.startsWith("pftl_")) {
          libraryStorage.setItem(STORAGE_KEYS.ONBOARDED, "true");
          return false;
        }
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function showLandingScreenIfNeeded() {
    if (!el.landingScreen) return false;
    if (!isFirstVisitUser()) return false;
    el.landingScreen.classList.remove("hidden");
    return true;
  }

  async function selectInitialHymnal(bookId) {
    if (!HYMNALS[bookId]) return;
    state.primaryHymnal = bookId;
    state.multiBookMode = false;
    state.enabledHymnals = [bookId];
    try {
      libraryStorage.setItem(STORAGE_KEYS.PRIMARY_HYMNAL, bookId);
      libraryStorage.setItem(STORAGE_KEYS.MULTI_BOOK, "false");
      saveJSON(STORAGE_KEYS.ENABLED_HYMNALS, [bookId]);
      libraryStorage.setItem(STORAGE_KEYS.ONBOARDED, "true");
    } catch (_) {}
    if (el.landingScreen) el.landingScreen.classList.add("hidden");
    await syncActiveBooks();
  }

  function showSyncNotice(message) {
    document.getElementById("syncSummary").textContent = message;
    document.getElementById("syncNotice").classList.toggle("hidden", !message);
  }
  document.getElementById("syncExport").onclick = exportBackup;
  document.getElementById("syncDetails").onclick = () => {
    switchTab("settings");
    const section = document.getElementById("cloudSyncSection");
    section.closest("details").open = true;
    section.querySelector("h3").tabIndex = -1;
    section.querySelector("h3").focus({ preventScroll: true });
    section.scrollIntoView({ block: "start" });
  };
  // The Firebase modules cannot load on a cold offline start.
  if (profiles.uid) {
    const checkConnection = () => {
      if (!window.SongLeaderCloud) showSyncNotice("Sync unavailable. Reopen online.");
    };
    if (!navigator.onLine) checkConnection();
    else window.addEventListener("load", checkConnection, { once: true });
  }

  // Firebase may be unavailable at cold start. Disconnect the local view
  // immediately and finish the matching sign-out when authentication returns.
  const guestButton = document.getElementById("leaveOfflineBtn");
  if (profiles.uid) {
    guestButton.classList.remove("hidden");
    guestButton.onclick = () => {
      if (!confirm("Return to the guest library now? Your account copy stays on this device. Reopen online to finish signing out of Google in Song Leader.")) return;
      try { profiles.leaveOffline(); }
      catch { alert("Could not switch libraries. Reconnect and sign out before sharing this device."); }
    };
  } else if (profiles.pendingSignOut()) {
    document.getElementById("cloudAvailability").textContent = "Using the guest library. Reopen online to finish signing out.";
  }

  window.SongLeaderCloudBridge = {
    showSyncNotice,
    getBackupPayload: buildBackupPayload,
    guestKeys,
    inService: () => Boolean(state.runner || serviceReview),
    applyCloudData(data, checkpoint, recovery) {
      const before = buildBackupPayload().data;
      profiles.batch(checkpoint,
        () => applyBackupData(data, { notifyCloud: false }),
        () => applyBackupData(before, { notifyCloud: false }), recovery);
      return syncActiveBooks();
    },
  };

  async function init() {
    applyTheme();
    applyReadability();
    const crawlerEl = document.getElementById("crawlerOverview");
    if (crawlerEl) crawlerEl.classList.add("hidden");
    applySearchFooterVisibility();
    applyHideTopicFilters();
    syncRoleDropdowns();
    syncSetlistFooterElementsUI();
    bindEvents();
    setupBackNavigation();
	initOnboardingModal();
    updatePitchUI();

    el.landingBookButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        selectInitialHymnal(btn.dataset.book);
      });
    });

    if (showLandingScreenIfNeeded()) {
      return;
    }

    await syncActiveBooks();
	
	async function selectInitialHymnal(bookId) {
    if (!HYMNALS[bookId]) return;
    state.primaryHymnal = bookId;
    state.multiBookMode = false;
    state.enabledHymnals = [bookId];
    try {
      libraryStorage.setItem(STORAGE_KEYS.PRIMARY_HYMNAL, bookId);
      libraryStorage.setItem(STORAGE_KEYS.MULTI_BOOK, "false");
      saveJSON(STORAGE_KEYS.ENABLED_HYMNALS, [bookId]);
      libraryStorage.setItem(STORAGE_KEYS.ONBOARDED, "true");
    } catch (_) {}
    if (el.landingScreen) el.landingScreen.classList.add("hidden");
    await syncActiveBooks();
    maybeShowOnboarding();
  }
  }

  init();
})();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .catch((err) => console.error('Service Worker registration failed:', err));
  });
}

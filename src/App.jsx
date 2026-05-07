import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  Search, Plus, X, Edit3, Trash2, ChevronDown, ChevronRight,
  Save, Cloud, CloudOff, RefreshCw, BookOpen, Music2,
  AlertCircle, Check, User, Filter
} from "lucide-react";

/* =========================================================================
   STORAGE KEYS & CONSTANTS
   ========================================================================= */
const STORAGE_KEY = "church-songs-v1";
const USER_NAME_KEY = "church-user-name";
const POLL_INTERVAL_MS = 4000;

const CATEGORIES = [
  "The Name",
  "Praise/Worship",
  "Miracles",
  "Surrender",
  "Dominion",
  "Revival",
  "Love of God",
  "Trust in God",
  "God's Faithfulness",
  "Progressions",
  "Minor moods",
];

const TIME_SIGNATURES = ["4/4", "6/8"];

/* =========================================================================
   SEED DATA — parsed from the original spreadsheet
   ========================================================================= */
const sid = (n) => `seed-${String(n).padStart(3, "0")}`;

const SEED_SONGS = [
  // The Name (4/4)
  { id: sid(1),  category: "The Name", timeSignature: "4/4", songName: "What a Beautiful Name", tag: "You have no rival", chords: "Bb - C - Dm7 - C/A", numbers: "4 - 5 - 6m7 - 5/6" },
  { id: sid(2),  category: "The Name", timeSignature: "4/4", songName: "I Speak Jesus", tag: "Shout Jesus from the mountains", chords: "F - Dm - Bb - Gm7 - F", numbers: "1 - 6m - 4 - 2m7 - 1" },
  { id: sid(3),  category: "The Name", timeSignature: "4/4", songName: "Holy Forever", tag: "Your name is the highest", chords: "Bb - C - Dm - Bb", numbers: "4 - 5 - 6m - 4" },
  { id: sid(4),  category: "The Name", timeSignature: "4/4", songName: "Wide as the Sky", tag: "Let all the other names fade away", chords: "Bb - Dm - C", numbers: "4 - 6 - 5" },
  { id: sid(5),  category: "The Name", timeSignature: "4/4", songName: "Psalm 18", tag: "I will call on the name of the Lord", chords: "F - C/E - F/Eb - Bb/D - Gdim7/Db", numbers: "" },
  { id: sid(6),  category: "The Name", timeSignature: "4/4", songName: "Jesus, Most Beautiful Name", tag: "No other name", chords: "Bb - C - Dm - Eb", numbers: "" },
  { id: sid(7),  category: "The Name", timeSignature: "4/4", songName: "Jesus, Most Beautiful Name", tag: "Be exalted, be exalted", chords: "Bb - C - Dm - Eb", numbers: "" },
  { id: sid(8),  category: "The Name", timeSignature: "4/4", songName: "How Great is Our God", tag: "Name above all names", chords: "F - Dm - Bb - C - F", numbers: "1 - 6m - 4 - 5 - 1" },

  // Praise/Worship (4/4)
  { id: sid(9),  category: "Praise/Worship", timeSignature: "4/4", songName: "Owe You Praise", tag: "For the ways that You have made", chords: "F - F/Eb - Bb/D - Gdim7/Db", numbers: "1 - 1/7b - 4/6 - 2dim7/5#" },
  { id: sid(10), category: "Praise/Worship", timeSignature: "4/4", songName: "Still Everything", tag: "Hallelujah", chords: "F - F/Eb - Bb/D - Gdim7/Db", numbers: "" },
  { id: sid(11), category: "Praise/Worship", timeSignature: "4/4", songName: "To Worship You I Live", tag: "", chords: "Bb - C - F", numbers: "4 - 5 - 1" },
  { id: sid(12), category: "Praise/Worship", timeSignature: "4/4", songName: "Show Me Your Face", tag: "Yahweh", chords: "Bb - C - Gdim7/C# - Dm", numbers: "4 - 5 - 2dim7/5# - 6m" },
  { id: sid(13), category: "Praise/Worship", timeSignature: "4/4", songName: "For Every Mountain", tag: "", chords: "Dm - Dm/C - Bbmaj7 - Gdim/A - D/C - Gm/Bb - Asus - Amaj/C# - Dm", numbers: "6m - 6m/5 - 4maj7 - 2dim/3 - 6maj/5 - 2m/4 - 3sus - 3maj/5# - 6m" },
  { id: sid(14), category: "Praise/Worship", timeSignature: "4/4", songName: "Always on Time", tag: "Never been a day", chords: "F - F/Eb - Bb/D - Gdim7", numbers: "1 - 1/7b - 4/6 - 2dim7/5#" },
  { id: sid(15), category: "Praise/Worship", timeSignature: "4/4", songName: "Worthy", tag: "Be exalted now in the heavens", chords: "Bb - C - F/D - Eb", numbers: "4 - 5 - 1/6 - 7b" },
  { id: sid(16), category: "Praise/Worship", timeSignature: "4/4", songName: "Better is One Day", tag: "", chords: "Bb - C - Bb - C", numbers: "4 - 5 - 4 - 5" },
  { id: sid(17), category: "Praise/Worship", timeSignature: "4/4", songName: "Worthy of It All", tag: "Day and night", chords: "F - C - Bb - C - F", numbers: "F - C/E - F/D - Bb" },

  // Praise/Worship (6/8)
  { id: sid(18), category: "Praise/Worship", timeSignature: "6/8", songName: "King of Glory", tag: "Sing Hallelujah", chords: "F - Dm - C - Bb", numbers: "1 - 6m - 5 - 4" },
  { id: sid(19), category: "Praise/Worship", timeSignature: "6/8", songName: "King of Glory", tag: "Dance in Your presence", chords: "", numbers: "" },
  { id: sid(20), category: "Praise/Worship", timeSignature: "6/8", songName: "Great Are You Lord", tag: "All the earth will shout", chords: "F - Bb/D - Bb - B", numbers: "1 - 4/6 - 4 - 1" },
  { id: sid(21), category: "Praise/Worship", timeSignature: "6/8", songName: "My Worship", tag: "And I will not be silent", chords: "F2/A - Bb - Dm - C", numbers: "F - Bb - Dm - C" },
  { id: sid(22), category: "Praise/Worship", timeSignature: "6/8", songName: "Gratitude", tag: "Come on my soul", chords: "F - C - Bb - C", numbers: "F - C - Bb - Dm - C" },
  { id: sid(23), category: "Praise/Worship", timeSignature: "6/8", songName: "I'm Not Ashamed", tag: "Lord I'm gonna dance for You", chords: "Fm - Fm/Ab - Bb - Fm", numbers: "1m - 1m/3b - 4 - 1m" },

  // Miracles (4/4)
  { id: sid(24), category: "Miracles", timeSignature: "4/4", songName: "Still Moving", tag: "", chords: "Bb - C - Dm C/E - F - Bb/G - F - Dm - C", numbers: "4 - 5 - 6m 5/7 - 1 - 4/2 - 1 - 6m - 5" },
  { id: sid(25), category: "Miracles", timeSignature: "4/4", songName: "Still Moving", tag: "Is there anything too hard", chords: "Bb - Dm - Bb - Dm", numbers: "4 - 6m - 4 - 6m" },
  { id: sid(26), category: "Miracles", timeSignature: "4/4", songName: "Waymaker", tag: "Even when I don't see it", chords: "Bb - F - C - Dm", numbers: "4 - 1 - 5 - 6m" },
  { id: sid(27), category: "Miracles", timeSignature: "4/4", songName: "This Place", tag: "A miracle can happen", chords: "F - C/E - Dm - Bb", numbers: "1 - 5/7 - 6m - 4" },
  { id: sid(28), category: "Miracles", timeSignature: "4/4", songName: "Made a Way", tag: "You move mountains", chords: "Bb - C - F ; Bb - C/E - F", numbers: "4 - 5 - 1 ; 4 - 5/7 - 1" },
  { id: sid(29), category: "Miracles", timeSignature: "4/4", songName: "Do It Again", tag: "I'm gonna watch my God do it again", chords: "F - F - Eb - Bb", numbers: "1 - 1 - 7b - 4" },
  { id: sid(30), category: "Miracles", timeSignature: "4/4", songName: "Same God", tag: "You answered prayers back then", chords: "F - C/E - Bb - C", numbers: "" },
  { id: sid(31), category: "Miracles", timeSignature: "4/4", songName: "Healer", tag: "Nothing is impossible", chords: "F/A - Bb - Dm - C", numbers: "" },
  { id: sid(32), category: "Miracles", timeSignature: "4/4", songName: "Believe For It", tag: "You said it I believe it", chords: "F - Dm - Bb - C", numbers: "F - Dm - Bb - C" },

  // Miracles (6/8)
  { id: sid(33), category: "Miracles", timeSignature: "6/8", songName: "More Than Able", tag: "You're not done with me yet", chords: "F - F/Eb - Bb/D - Bbm/Db", numbers: "1 - 1/7b - 4/6 - 4m/5#" },

  // Surrender (4/4)
  { id: sid(34), category: "Surrender", timeSignature: "4/4", songName: "More Than This", tag: "Everything", chords: "Bb - C - C/A", numbers: "4 - 5 - 5/3" },
  { id: sid(35), category: "Surrender", timeSignature: "4/4", songName: "More Than This", tag: "My heart cries holy", chords: "", numbers: "" },
  { id: sid(36), category: "Surrender", timeSignature: "4/4", songName: "Called to Be", tag: "I'll say yes, yes, I agree", chords: "Eb - Bb - F", numbers: "7b - 4 - 1" },
  { id: sid(37), category: "Surrender", timeSignature: "4/4", songName: "I Give Myself Away", tag: "My life is not my own", chords: "F - C/E - Dm - C - Bb", numbers: "" },
  { id: sid(38), category: "Surrender", timeSignature: "4/4", songName: "Withholding Nothing", tag: "I surrender all to You", chords: "Gm - F/A - C", numbers: "" },
  { id: sid(39), category: "Surrender", timeSignature: "4/4", songName: "Withholding Nothing", tag: "I give You all of me", chords: "Bb - Dm - C", numbers: "" },
  { id: sid(40), category: "Surrender", timeSignature: "4/4", songName: "Withholding Nothing", tag: "King Jesus my Savior", chords: "Bb - Dm - C", numbers: "" },

  // Surrender (6/8)
  { id: sid(41), category: "Surrender", timeSignature: "6/8", songName: "Potter", tag: "Make me and mold me", chords: "Bb/G - Dm - Bb - C", numbers: "4/2 - 6m - 4 - 5" },
  { id: sid(42), category: "Surrender", timeSignature: "6/8", songName: "Jesus Be the Center", tag: "From my heart to the heavens", chords: "C - Dm - Bb - C", numbers: "5 - 6m - 4 - 5" },

  // Dominion (4/4)
  { id: sid(43), category: "Dominion", timeSignature: "4/4", songName: "Surrounded", tag: "This is how I fight my battles", chords: "F - C/E - F/Eb - Bb/D - Gdim7/Db", numbers: "1 - 5/7 - 1/7b - 4/6 - 2dim7/5#" },
  { id: sid(44), category: "Dominion", timeSignature: "4/4", songName: "This Is My Victory", tag: "", chords: "F - C/E - F/Eb - Bb/D - Gdim7/Db", numbers: "" },
  { id: sid(45), category: "Dominion", timeSignature: "4/4", songName: "Break Every Chain", tag: "I hear the chains falling", chords: "Dm - Bb - F - C", numbers: "6m - 4 - 1 - 5" },
  { id: sid(46), category: "Dominion", timeSignature: "4/4", songName: "Victor's Crown", tag: "Every high thing must come down", chords: "Bb - F - C - F/D", numbers: "4 - 1 - 5 - 1/6" },

  // Dominion (6/8)
  { id: sid(47), category: "Dominion", timeSignature: "6/8", songName: "Over and Over", tag: "You are my champion", chords: "F - Dm - Bb - C", numbers: "1 - 6m - 4 - 5" },
  { id: sid(48), category: "Dominion", timeSignature: "6/8", songName: "Over and Over", tag: "Who are you great mountain", chords: "F - Bb - Dm - Bb", numbers: "" },
  { id: sid(49), category: "Dominion", timeSignature: "6/8", songName: "Never Lost", tag: "Who are you great mountain", chords: "F - Bb - Dm - Bb", numbers: "1 - 4 - 6m - 4" },

  // Revival (4/4)
  { id: sid(50), category: "Revival", timeSignature: "4/4", songName: "We Want Revival", tag: "Let the heavens open up", chords: "Dm - Bb - F - C", numbers: "Dm - Bb - F - C" },
  { id: sid(51), category: "Revival", timeSignature: "4/4", songName: "We Want Revival", tag: "Blow wind blow", chords: "Bb - C - Dm - C/A", numbers: "" },
  { id: sid(52), category: "Revival", timeSignature: "4/4", songName: "Hear Us From Heaven", tag: "", chords: "F - C/E - Bb", numbers: "1 - 5/7 - 4" },

  // Love of God (4/4)
  { id: sid(53), category: "Love of God", timeSignature: "4/4", songName: "Wrap Me in Your Arms", tag: "Take me to that place Lord", chords: "Dm - C - C/A - Bb", numbers: "6m - 5 - 5/3 - 4" },
  { id: sid(54), category: "Love of God", timeSignature: "4/4", songName: "What a God", tag: "If the highest place / One word", chords: "Bb - C - Dm - C/A", numbers: "4 - 5 - 6m - 5/3" },

  // Love of God (6/8)
  { id: sid(55), category: "Love of God", timeSignature: "6/8", songName: "He Loves Us", tag: "", chords: "F - Dm - F/C - Bb", numbers: "1 - 6m - 1/5 - 4" },
  { id: sid(56), category: "Love of God", timeSignature: "6/8", songName: "I Believe", tag: "On that cross Your blood", chords: "F - C/E - F/D - Bb", numbers: "1 - 5/7 - 1/6 - 4" },
  { id: sid(57), category: "Love of God", timeSignature: "6/8", songName: "Clean", tag: "Washed in the blood", chords: "Bb - C - F/A - F/D", numbers: "4 - 5 - 1/3 - 1/6" },
  { id: sid(58), category: "Love of God", timeSignature: "6/8", songName: "Moving Forward", tag: "You make all things new", chords: "Bb - Dm - Bb - F", numbers: "4 - 6m - 4 - 1" },

  // Trust in God (4/4)
  { id: sid(59), category: "Trust in God", timeSignature: "4/4", songName: "I Trust in God", tag: "", chords: "F - Dm - Bb - C", numbers: "1 - 6m - 4 - 5" },
  { id: sid(60), category: "Trust in God", timeSignature: "4/4", songName: "I Believe", tag: "On that cross", chords: "F - C - Bb/G - F/A - Bb - C", numbers: "" },
  { id: sid(61), category: "Trust in God", timeSignature: "4/4", songName: "I Believe", tag: "You rose again", chords: "", numbers: "" },
  { id: sid(62), category: "Trust in God", timeSignature: "4/4", songName: "I Believe", tag: "The gates of hell", chords: "", numbers: "" },
  { id: sid(63), category: "Trust in God", timeSignature: "4/4", songName: "I Believe", tag: "One day soon", chords: "", numbers: "" },

  // God's Faithfulness (4/4)
  { id: sid(64), category: "God's Faithfulness", timeSignature: "4/4", songName: "Goodness of God (key: Ab)", tag: "Your goodness is running after", chords: "Db - Ab; Ab/C - Db - Eb - Ab", numbers: "4 - 1; 1/3 - 4 - 5 - 1" },
  { id: sid(65), category: "God's Faithfulness", timeSignature: "4/4", songName: "After All These Years", tag: "", chords: "C - C/D - Bb - Bb/G - F - C", numbers: "5 - 5/6 - 4 - 4/2 - 1 - 5" },
  { id: sid(66), category: "God's Faithfulness", timeSignature: "4/4", songName: "From Generation to Generation", tag: "", chords: "C - C/D - Bb - C - C/D - Bb", numbers: "5 - 5/6 - 4 - 5 - 5/6 - 4" },

  // God's Faithfulness (6/8)
  { id: sid(67), category: "God's Faithfulness", timeSignature: "6/8", songName: "Firm Foundation", tag: "Rain came wind blew", chords: "Bb - C - F/A - F/D", numbers: "4 - 5 - 1/3 - 1/6" },

  // Progressions (number-progression patterns paired with example songs)
  { id: sid(68), category: "Progressions", timeSignature: "4/4", songName: "You're Still Everything", tag: "Pattern", chords: "", numbers: "1 - 1/7b - 4/6 - 2dim7/6b" },
  { id: sid(69), category: "Progressions", timeSignature: "4/4", songName: "I Will Sing Hallelujah", tag: "Pattern", chords: "", numbers: "1m - 1m/7b - 1m/6b - 5sus" },
  { id: sid(70), category: "Progressions", timeSignature: "4/4", songName: "Waymaker", tag: "Pattern", chords: "", numbers: "4 - 1 - 5 - 6m" },
  { id: sid(71), category: "Progressions", timeSignature: "4/4", songName: "From My Heart to the Heavens", tag: "Pattern", chords: "", numbers: "5 - 6m - 4 - 5" },
  { id: sid(72), category: "Progressions", timeSignature: "6/8", songName: "All the Earth Will Shout Your Praise", tag: "Pattern", chords: "", numbers: "1 - 4/6 - 4 - 1" },
  { id: sid(73), category: "Progressions", timeSignature: "4/4", songName: "From Generation to Generation", tag: "Pattern", chords: "", numbers: "5 - 5/6 - 4 - 5" },

  // Minor moods
  { id: sid(74), category: "Minor moods", timeSignature: "",    songName: "I Will Sing Hallelujah", tag: "Minor mood", chords: "Fm - Fm/Eb - Fm/Db - Csus", numbers: "" },
  { id: sid(75), category: "Minor moods", timeSignature: "",    songName: "House of Prayer (Am)", tag: "Minor mood", chords: "Am - G/A - F9 - G", numbers: "" },
  { id: sid(76), category: "Minor moods", timeSignature: "",    songName: "House of Prayer (Fm)", tag: "Minor mood", chords: "Fm - Eb/F - Db9 - Eb", numbers: "" },
  { id: sid(77), category: "Minor moods", timeSignature: "",    songName: "Let It Rain", tag: "Minor mood", chords: "Fm - Db - Ab - Eb", numbers: "" },
];

/* =========================================================================
   HELPERS
   ========================================================================= */
const newId = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
};

const stamp = () => Date.now();

const fmtRelative = (ts) => {
  if (!ts) return "";
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 5) return "just now";
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return new Date(ts).toLocaleDateString();
};

/* =========================================================================
   APP
   ========================================================================= */
export default function App() {
  const [songs, setSongs] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [activeTime, setActiveTime] = useState("All");
  const [collapsed, setCollapsed] = useState({});

  const [editingId, setEditingId] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const [userName, setUserName] = useState("");
  const [showNameModal, setShowNameModal] = useState(false);

  const [syncStatus, setSyncStatus] = useState("loading"); // loading | synced | saving | error
  const [lastSync, setLastSync] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [, forceTick] = useState(0); // for refreshing relative timestamps

  const localSnapshot = useRef("");
  const pollRef = useRef(null);

  /* ---------- initial load + name ---------- */
  useEffect(() => {
    (async () => {
      try {
        // Personal: user name
        try {
          const u = await window.storage.get(USER_NAME_KEY, false);
          if (u && u.value) setUserName(u.value);
          else setShowNameModal(true);
        } catch {
          setShowNameModal(true);
        }

        // Shared: songs
        let data = null;
        try {
          data = await window.storage.get(STORAGE_KEY, true);
        } catch {
          data = null;
        }

        if (data && data.value) {
          const parsed = JSON.parse(data.value);
          setSongs(parsed);
          localSnapshot.current = data.value;
        } else {
          setSeeding(true);
          const seed = SEED_SONGS.map((s) => ({
            ...s,
            modified: stamp(),
            modifiedBy: "(initial)",
          }));
          await window.storage.set(STORAGE_KEY, JSON.stringify(seed), true);
          setSongs(seed);
          localSnapshot.current = JSON.stringify(seed);
          setSeeding(false);
        }

        setLoaded(true);
        setSyncStatus("synced");
        setLastSync(Date.now());
      } catch (err) {
        console.error("Load error:", err);
        setSyncStatus("error");
        setErrorMsg("Could not load shared library. You can still browse below.");
        setSongs(SEED_SONGS.map((s) => ({ ...s, modified: 0, modifiedBy: "" })));
        setLoaded(true);
      }
    })();
  }, []);

  /* ---------- polling for changes from other users ---------- */
  const pollOnce = useCallback(async () => {
    try {
      const res = await window.storage.get(STORAGE_KEY, true);
      if (res && res.value && res.value !== localSnapshot.current) {
        const remote = JSON.parse(res.value);
        setSongs(remote);
        localSnapshot.current = res.value;
      }
      setSyncStatus("synced");
      setLastSync(Date.now());
    } catch (err) {
      setSyncStatus("error");
    }
  }, []);

  useEffect(() => {
    if (!loaded) return;
    pollRef.current = setInterval(pollOnce, POLL_INTERVAL_MS);
    // Instant cross-tab updates via BroadcastChannel
    const unsub = window.storage.onRemoteChange
      ? window.storage.onRemoteChange((key) => {
          if (key === STORAGE_KEY) pollOnce();
        })
      : () => {};
    return () => {
      clearInterval(pollRef.current);
      unsub();
    };
  }, [loaded, pollOnce]);

  // refresh relative timestamps every 15s
  useEffect(() => {
    const t = setInterval(() => forceTick((x) => x + 1), 15000);
    return () => clearInterval(t);
  }, []);

  /* ---------- save to shared storage ---------- */
  const saveSongs = async (next) => {
    setSyncStatus("saving");
    try {
      const json = JSON.stringify(next);
      await window.storage.set(STORAGE_KEY, json, true);
      localSnapshot.current = json;
      setSongs(next);
      setSyncStatus("synced");
      setLastSync(Date.now());
    } catch (err) {
      console.error("Save error:", err);
      setSyncStatus("error");
      setErrorMsg("Could not save. Your change may not be visible to others.");
    }
  };

  /* ---------- CRUD ---------- */
  const handleAdd = async (entry) => {
    const item = {
      id: newId(),
      category: entry.category || "The Name",
      timeSignature: entry.timeSignature || "",
      songName: entry.songName.trim(),
      tag: entry.tag.trim(),
      chords: entry.chords.trim(),
      numbers: entry.numbers.trim(),
      modified: stamp(),
      modifiedBy: userName || "anonymous",
    };
    await saveSongs([...songs, item]);
    setShowAdd(false);
  };

  const handleUpdate = async (id, changes) => {
    const next = songs.map((s) =>
      s.id === id
        ? { ...s, ...changes, modified: stamp(), modifiedBy: userName || "anonymous" }
        : s
    );
    await saveSongs(next);
    setEditingId(null);
  };

  const handleDelete = async (id) => {
    await saveSongs(songs.filter((s) => s.id !== id));
    setConfirmDelete(null);
  };

  const saveUserName = async (name) => {
    const trimmed = (name || "").trim() || "anonymous";
    setUserName(trimmed);
    try { await window.storage.set(USER_NAME_KEY, trimmed, false); } catch {}
    setShowNameModal(false);
  };

  /* ---------- filtering & grouping ---------- */
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return songs.filter((s) => {
      if (activeCategory !== "All" && s.category !== activeCategory) return false;
      if (activeTime !== "All" && s.timeSignature !== activeTime) return false;
      if (!q) return true;
      return (
        s.songName.toLowerCase().includes(q) ||
        s.tag.toLowerCase().includes(q) ||
        s.chords.toLowerCase().includes(q) ||
        s.numbers.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [songs, search, activeCategory, activeTime]);

  const grouped = useMemo(() => {
    const out = {};
    for (const c of CATEGORIES) out[c] = [];
    for (const s of filtered) {
      if (!out[s.category]) out[s.category] = [];
      out[s.category].push(s);
    }
    return out;
  }, [filtered]);

  const totalCount = songs.length;

  /* ---------- styles (custom fonts + tokens) ---------- */
  const styleSheet = `
    @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600;9..144,700;9..144,800&family=Manrope:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap');

    .font-display { font-family: 'Fraunces', 'Iowan Old Style', Georgia, serif; font-optical-sizing: auto; }
    .font-body { font-family: 'Manrope', -apple-system, system-ui, sans-serif; }
    .font-mono { font-family: 'JetBrains Mono', ui-monospace, Menlo, monospace; }

    .paper-bg {
      background-color: #F4EDDC;
      background-image:
        radial-gradient(circle at 25% 10%, rgba(168, 123, 61, 0.06), transparent 40%),
        radial-gradient(circle at 75% 80%, rgba(122, 42, 38, 0.05), transparent 45%);
    }

    .grain {
      background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.45  0 0 0 0 0.30  0 0 0 0 0.15  0 0 0 0.07 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    }

    .card-shadow {
      box-shadow: 0 1px 0 rgba(42, 31, 24, 0.04), 0 4px 12px -4px rgba(42, 31, 24, 0.08);
    }

    @keyframes fadeUp { from { opacity:0; transform: translateY(6px);} to { opacity:1; transform: none;} }
    .fade-up { animation: fadeUp .35s ease-out both; }

    @keyframes spin { to { transform: rotate(360deg); } }
    .spin { animation: spin 1.4s linear infinite; }

    .ornament::before, .ornament::after {
      content: '✦'; color: #A87B3D; opacity: .5; padding: 0 .65em; font-size: .8em; vertical-align: middle;
    }

    .scrollbar-fine::-webkit-scrollbar { height: 6px; width: 6px; }
    .scrollbar-fine::-webkit-scrollbar-thumb { background: #DDD0AC; border-radius: 999px; }

    /* Inputs */
    .ch-input {
      background: #FBF7EE;
      border: 1px solid #DDD0AC;
      border-radius: 8px;
      padding: 0.55rem 0.75rem;
      color: #2A1F18;
      transition: border-color .15s, box-shadow .15s;
      width: 100%;
    }
    .ch-input:focus { outline: none; border-color: #7A2A2A; box-shadow: 0 0 0 3px rgba(122,42,38,0.10); }

    .ch-btn {
      display: inline-flex; align-items: center; gap: 0.4rem;
      padding: 0.55rem 0.95rem; border-radius: 8px;
      font-weight: 600; font-size: 0.875rem; transition: all .15s;
    }
    .ch-btn-primary { background: #7A2A2A; color: #FBF7EE; }
    .ch-btn-primary:hover { background: #5F1F1F; }
    .ch-btn-ghost { background: transparent; color: #6B5D4F; border: 1px solid #DDD0AC; }
    .ch-btn-ghost:hover { background: #EEE6CF; color: #2A1F18; }
    .ch-btn-danger { background: transparent; color: #7A2A2A; border: 1px solid rgba(122, 42, 38, 0.3); }
    .ch-btn-danger:hover { background: #7A2A2A; color: #FBF7EE; }
  `;

  /* =========================================================================
     RENDER
     ========================================================================= */
  return (
    <div className="font-body min-h-screen text-[#2A1F18] paper-bg relative">
      <style>{styleSheet}</style>
      <div className="absolute inset-0 grain opacity-[0.4] pointer-events-none mix-blend-multiply" />

      <div className="relative max-w-3xl mx-auto px-4 sm:px-6 pt-6 pb-32">

        {/* ============ HEADER ============ */}
        <header className="mb-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-[#7A2A2A] flex items-center justify-center text-[#FBF7EE] card-shadow shrink-0">
                <BookOpen className="w-5 h-5" strokeWidth={1.6} />
              </div>
              <div>
                <h1 className="font-display text-2xl sm:text-3xl tracking-tight font-semibold leading-tight">
                  Worship Tags
                </h1>
                <p className="font-display italic text-[#6B5D4F] text-sm leading-tight">
                  shared cue book for the team
                </p>
              </div>
            </div>
            <SyncBadge status={syncStatus} lastSync={lastSync} onRefresh={pollOnce} />
          </div>

          {/* identity strip */}
          <div className="mt-4 flex items-center justify-between text-xs text-[#6B5D4F]">
            <button
              onClick={() => setShowNameModal(true)}
              className="flex items-center gap-1.5 hover:text-[#2A1F18] transition-colors"
            >
              <User className="w-3.5 h-3.5" />
              <span>{userName ? `Editing as ${userName}` : "Set your name"}</span>
            </button>
            <span className="font-mono text-[11px] tracking-wider">
              {totalCount} {totalCount === 1 ? "entry" : "entries"}
            </span>
          </div>
        </header>

        {/* ============ ERROR BANNER ============ */}
        {errorMsg && (
          <div className="mb-4 flex items-start gap-2 px-4 py-3 rounded-lg bg-[#7A2A2A]/8 border border-[#7A2A2A]/20 text-[#7A2A2A] text-sm fade-up">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <div className="flex-1">{errorMsg}</div>
            <button onClick={() => setErrorMsg("")} className="hover:opacity-70">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ============ SEARCH ============ */}
        <div className="mb-4 relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6B5D4F]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search song, cue, chord, or progression…"
            className="ch-input pl-10 pr-9 text-base"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B5D4F] hover:text-[#2A1F18]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* ============ FILTERS ============ */}
        <FilterBar
          activeCategory={activeCategory}
          setActiveCategory={setActiveCategory}
          activeTime={activeTime}
          setActiveTime={setActiveTime}
        />

        {/* ============ ADD BUTTON ============ */}
        <div className="flex items-center justify-between mb-4 mt-5">
          <h2 className="font-display text-sm uppercase tracking-[0.18em] text-[#6B5D4F]">
            <span className="ornament">Library</span>
          </h2>
          <button
            onClick={() => setShowAdd(true)}
            className="ch-btn ch-btn-primary"
          >
            <Plus className="w-4 h-4" />
            Add entry
          </button>
        </div>

        {/* ============ ADD FORM ============ */}
        {showAdd && (
          <div className="mb-6 fade-up">
            <SongForm
              onSubmit={handleAdd}
              onCancel={() => setShowAdd(false)}
              title="New entry"
            />
          </div>
        )}

        {/* ============ LOADING / SEEDING ============ */}
        {!loaded && <SkeletonState />}
        {loaded && seeding && (
          <div className="text-center py-10 text-[#6B5D4F] text-sm">
            <RefreshCw className="w-5 h-5 mx-auto mb-2 spin" />
            Setting up the shared library…
          </div>
        )}

        {/* ============ EMPTY STATE ============ */}
        {loaded && !seeding && filtered.length === 0 && (
          <div className="text-center py-16 fade-up">
            <Music2 className="w-10 h-10 mx-auto text-[#A87B3D] opacity-60 mb-3" strokeWidth={1.4} />
            <p className="font-display text-xl text-[#2A1F18] mb-1">No matches</p>
            <p className="text-sm text-[#6B5D4F]">
              {search ? `Nothing for "${search}"` : "No entries in this filter"}
            </p>
          </div>
        )}

        {/* ============ GROUPED LIST ============ */}
        {loaded && !seeding && filtered.length > 0 && (
          <div className="space-y-7">
            {CATEGORIES.map((cat) => {
              const items = grouped[cat] || [];
              if (items.length === 0) return null;
              const isCollapsed = !!collapsed[cat];
              return (
                <section key={cat} className="fade-up">
                  <button
                    onClick={() => setCollapsed((p) => ({ ...p, [cat]: !p[cat] }))}
                    className="w-full flex items-center gap-2 text-left mb-3 group"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-[#A87B3D]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#A87B3D]" />
                    )}
                    <h3 className="font-display text-xl font-semibold tracking-tight text-[#2A1F18] group-hover:text-[#7A2A2A] transition-colors">
                      {cat}
                    </h3>
                    <span className="font-mono text-[11px] text-[#6B5D4F] ml-auto tracking-wider">
                      {items.length}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <div className="space-y-2.5">
                      {items.map((song) =>
                        editingId === song.id ? (
                          <SongForm
                            key={song.id}
                            initial={song}
                            onSubmit={(data) => handleUpdate(song.id, data)}
                            onCancel={() => setEditingId(null)}
                            title="Edit entry"
                          />
                        ) : (
                          <SongCard
                            key={song.id}
                            song={song}
                            onEdit={() => setEditingId(song.id)}
                            onDelete={() => setConfirmDelete(song)}
                            highlight={search.trim()}
                          />
                        )
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}

      </div>

      {/* ============ NAME MODAL ============ */}
      {showNameModal && (
        <NameModal
          initial={userName}
          onSave={saveUserName}
          onClose={userName ? () => setShowNameModal(false) : null}
        />
      )}

      {/* ============ DELETE CONFIRM ============ */}
      {confirmDelete && (
        <ConfirmDialog
          song={confirmDelete}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => handleDelete(confirmDelete.id)}
        />
      )}
    </div>
  );
}

/* =========================================================================
   SUB-COMPONENTS
   ========================================================================= */

function SyncBadge({ status, lastSync, onRefresh }) {
  const label =
    status === "loading" ? "Connecting…"
    : status === "saving" ? "Saving…"
    : status === "error" ? "Offline"
    : "Live";

  const Icon = status === "error" ? CloudOff : Cloud;
  const color =
    status === "error" ? "text-[#7A2A2A] bg-[#7A2A2A]/8 border-[#7A2A2A]/20"
    : status === "saving" || status === "loading" ? "text-[#A87B3D] bg-[#A87B3D]/8 border-[#A87B3D]/20"
    : "text-[#3F6B47] bg-[#3F6B47]/8 border-[#3F6B47]/25";

  return (
    <button
      onClick={onRefresh}
      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-medium tracking-wide ${color} hover:opacity-90 transition-opacity`}
      title={lastSync ? `Last sync ${fmtRelative(lastSync)}` : "Click to refresh"}
    >
      <Icon className={`w-3 h-3 ${status === "saving" || status === "loading" ? "spin" : ""}`} />
      {label}
    </button>
  );
}

function FilterBar({ activeCategory, setActiveCategory, activeTime, setActiveTime }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-fine pb-1 -mx-1 px-1">
        <FilterChip
          active={activeCategory === "All"}
          onClick={() => setActiveCategory("All")}
        >
          All categories
        </FilterChip>
        {CATEGORIES.map((c) => (
          <FilterChip
            key={c}
            active={activeCategory === c}
            onClick={() => setActiveCategory(c)}
          >
            {c}
          </FilterChip>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <Filter className="w-3.5 h-3.5 text-[#A87B3D]" />
        <FilterChip
          small
          active={activeTime === "All"}
          onClick={() => setActiveTime("All")}
        >
          Any time
        </FilterChip>
        {TIME_SIGNATURES.map((t) => (
          <FilterChip
            key={t}
            small
            active={activeTime === t}
            onClick={() => setActiveTime(t)}
          >
            {t}
          </FilterChip>
        ))}
      </div>
    </div>
  );
}

function FilterChip({ children, active, onClick, small }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 rounded-full transition-all whitespace-nowrap ${
        small ? "px-3 py-1 text-[11px]" : "px-3.5 py-1.5 text-xs"
      } ${
        active
          ? "bg-[#2A1F18] text-[#FBF7EE] font-semibold"
          : "bg-[#FBF7EE] text-[#6B5D4F] border border-[#DDD0AC] hover:text-[#2A1F18] hover:border-[#A87B3D]"
      }`}
    >
      {children}
    </button>
  );
}

function highlightText(text, query) {
  if (!query || !text) return text;
  const q = query.toLowerCase();
  const lower = text.toLowerCase();
  const idx = lower.indexOf(q);
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-[#A87B3D]/25 text-[#2A1F18] px-0.5 rounded-sm">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

function SongCard({ song, onEdit, onDelete, highlight }) {
  return (
    <article className="bg-[#FBF7EE] border border-[#DDD0AC] rounded-xl p-4 card-shadow group hover:border-[#A87B3D] transition-colors">
      <div className="flex items-start justify-between gap-3 mb-1.5">
        <h4 className="font-display text-[17px] font-semibold leading-tight text-[#2A1F18]">
          {highlightText(song.songName || "(untitled)", highlight)}
        </h4>
        {song.timeSignature && (
          <span className="shrink-0 font-mono text-[10px] tracking-wider px-1.5 py-0.5 rounded bg-[#2A1F18]/6 text-[#6B5D4F] border border-[#DDD0AC]">
            {song.timeSignature}
          </span>
        )}
      </div>

      {song.tag && (
        <p className="font-display italic text-[#7A2A2A] text-[15px] leading-snug mb-2.5">
          “{highlightText(song.tag, highlight)}”
        </p>
      )}

      {(song.chords || song.numbers) && (
        <div className="space-y-1 mb-3">
          {song.chords && (
            <div className="flex gap-2.5 items-baseline">
              <span className="font-display text-[10px] uppercase tracking-[0.2em] text-[#A87B3D] w-12 shrink-0">
                Chords
              </span>
              <code className="font-mono text-[13px] text-[#2A1F18] break-all">
                {highlightText(song.chords, highlight)}
              </code>
            </div>
          )}
          {song.numbers && (
            <div className="flex gap-2.5 items-baseline">
              <span className="font-display text-[10px] uppercase tracking-[0.2em] text-[#A87B3D] w-12 shrink-0">
                Numbers
              </span>
              <code className="font-mono text-[13px] text-[#6B5D4F] break-all">
                {highlightText(song.numbers, highlight)}
              </code>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center justify-between pt-2 border-t border-[#DDD0AC]/60">
        <div className="text-[11px] text-[#6B5D4F]">
          {song.modified ? (
            <>
              edited {fmtRelative(song.modified)}
              {song.modifiedBy && song.modifiedBy !== "(initial)" && (
                <> · <span className="font-medium text-[#2A1F18]">{song.modifiedBy}</span></>
              )}
            </>
          ) : (
            <span className="opacity-60">from original sheet</span>
          )}
        </div>
        <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
          <button
            onClick={onEdit}
            className="p-1.5 rounded hover:bg-[#EEE6CF] text-[#6B5D4F] hover:text-[#2A1F18]"
            title="Edit"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onDelete}
            className="p-1.5 rounded hover:bg-[#7A2A2A]/10 text-[#6B5D4F] hover:text-[#7A2A2A]"
            title="Delete"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
}

function SongForm({ initial, onSubmit, onCancel, title }) {
  const [songName, setSongName] = useState(initial?.songName || "");
  const [tag, setTag] = useState(initial?.tag || "");
  const [chords, setChords] = useState(initial?.chords || "");
  const [numbers, setNumbers] = useState(initial?.numbers || "");
  const [category, setCategory] = useState(initial?.category || "The Name");
  const [timeSignature, setTimeSignature] = useState(initial?.timeSignature || "4/4");

  const submit = () => {
    if (!songName.trim()) return;
    onSubmit({ songName, tag, chords, numbers, category, timeSignature });
  };

  return (
    <div className="bg-[#FBF7EE] border-2 border-[#7A2A2A]/40 rounded-xl p-4 card-shadow fade-up">
      <h4 className="font-display text-base font-semibold text-[#7A2A2A] mb-3">{title}</h4>

      <div className="space-y-3">
        <div>
          <label className="font-display text-[10px] uppercase tracking-[0.2em] text-[#A87B3D] block mb-1">
            Song name
          </label>
          <input
            type="text"
            value={songName}
            onChange={(e) => setSongName(e.target.value)}
            placeholder="e.g. Holy Forever"
            className="ch-input"
            autoFocus
          />
        </div>

        <div>
          <label className="font-display text-[10px] uppercase tracking-[0.2em] text-[#A87B3D] block mb-1">
            Cue / Tag (lyric trigger)
          </label>
          <input
            type="text"
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            placeholder="e.g. Your name is the highest"
            className="ch-input"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="font-display text-[10px] uppercase tracking-[0.2em] text-[#A87B3D] block mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="ch-input pr-8 appearance-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="font-display text-[10px] uppercase tracking-[0.2em] text-[#A87B3D] block mb-1">
              Time
            </label>
            <select
              value={timeSignature}
              onChange={(e) => setTimeSignature(e.target.value)}
              className="ch-input pr-8 appearance-none"
            >
              <option value="">—</option>
              {TIME_SIGNATURES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="font-display text-[10px] uppercase tracking-[0.2em] text-[#A87B3D] block mb-1">
            Chords
          </label>
          <input
            type="text"
            value={chords}
            onChange={(e) => setChords(e.target.value)}
            placeholder="Bb - C - Dm - Bb"
            className="ch-input font-mono text-sm"
          />
        </div>

        <div>
          <label className="font-display text-[10px] uppercase tracking-[0.2em] text-[#A87B3D] block mb-1">
            Number progression
          </label>
          <input
            type="text"
            value={numbers}
            onChange={(e) => setNumbers(e.target.value)}
            placeholder="4 - 5 - 6m - 4"
            className="ch-input font-mono text-sm"
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 mt-4">
        <button onClick={onCancel} className="ch-btn ch-btn-ghost">
          <X className="w-4 h-4" /> Cancel
        </button>
        <button
          onClick={submit}
          disabled={!songName.trim()}
          className={`ch-btn ${songName.trim() ? "ch-btn-primary" : "ch-btn-ghost opacity-50 cursor-not-allowed"}`}
        >
          <Save className="w-4 h-4" /> Save
        </button>
      </div>
    </div>
  );
}

function NameModal({ initial, onSave, onClose }) {
  const [name, setName] = useState(initial || "");

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center px-4 pb-4 sm:pb-0">
      <div
        className="absolute inset-0 bg-[#2A1F18]/40 backdrop-blur-sm"
        onClick={onClose || undefined}
      />
      <div className="relative bg-[#FBF7EE] border border-[#DDD0AC] rounded-2xl p-6 max-w-sm w-full card-shadow fade-up">
        <h3 className="font-display text-xl font-semibold mb-1 text-[#2A1F18]">
          Welcome to the team book
        </h3>
        <p className="text-sm text-[#6B5D4F] mb-4">
          Set your name so the team knows who edits what. This stays on your device.
        </p>
        <input
          type="text"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onSave(name)}
          placeholder="e.g. Pastor Mike"
          className="ch-input mb-4"
        />
        <div className="flex justify-end gap-2">
          {onClose && (
            <button onClick={onClose} className="ch-btn ch-btn-ghost">Cancel</button>
          )}
          <button onClick={() => onSave(name)} className="ch-btn ch-btn-primary">
            <Check className="w-4 h-4" /> Save
          </button>
        </div>
      </div>
    </div>
  );
}

function ConfirmDialog({ song, onCancel, onConfirm }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center px-4 pb-4 sm:pb-0">
      <div className="absolute inset-0 bg-[#2A1F18]/40 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative bg-[#FBF7EE] border border-[#DDD0AC] rounded-2xl p-6 max-w-sm w-full card-shadow fade-up">
        <div className="flex items-start gap-3 mb-3">
          <div className="w-10 h-10 rounded-full bg-[#7A2A2A]/10 flex items-center justify-center shrink-0">
            <AlertCircle className="w-5 h-5 text-[#7A2A2A]" />
          </div>
          <div>
            <h3 className="font-display text-lg font-semibold text-[#2A1F18]">Delete this entry?</h3>
            <p className="text-sm text-[#6B5D4F] mt-1">
              <span className="font-semibold">{song.songName}</span>
              {song.tag && <> — “{song.tag}”</>}
              <br />
              <span className="text-[#7A2A2A]">This affects everyone using the library.</span>
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-2 mt-5">
          <button onClick={onCancel} className="ch-btn ch-btn-ghost">Keep it</button>
          <button onClick={onConfirm} className="ch-btn ch-btn-danger font-semibold">
            <Trash2 className="w-4 h-4" /> Delete
          </button>
        </div>
      </div>
    </div>
  );
}

function SkeletonState() {
  return (
    <div className="space-y-3">
      {[1, 2, 3].map((i) => (
        <div key={i} className="bg-[#FBF7EE]/60 border border-[#DDD0AC]/50 rounded-xl p-4">
          <div className="h-4 w-2/3 bg-[#DDD0AC]/50 rounded mb-2" />
          <div className="h-3 w-1/2 bg-[#DDD0AC]/40 rounded mb-3" />
          <div className="h-3 w-3/4 bg-[#DDD0AC]/30 rounded" />
        </div>
      ))}
    </div>
  );
}

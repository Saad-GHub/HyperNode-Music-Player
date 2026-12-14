/*
 * HyperNode Music Player - C++ engine
 * DSA semester project: Muhammad Saad Ali Khan (251201044), Usman Tahir (251201024)
 *
 * All the data structures here are written by hand with new/delete:
 * singly, doubly and circular linked lists, a queue, stacks, a hash table,
 * a BST and a max-heap, plus merge sort and Fisher-Yates shuffle.
 * We only use string and the stream classes for reading and writing text.
 *
 * The Electron app sends one command per line on stdin and we answer
 * with one line of JSON on stdout.
 */

#include <cctype>
#include <cstdio>
#include <ctime>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>

using namespace std;

// ===== Memory tracking (to check for leaks) =====
// every node has a NodeCounter inside it, so we can count how many nodes
// are alive. after RESET_ALL this should go back to the starting value.

static long liveNodes = 0;
static long totalAllocs = 0;
static long liveArrays = 0;

struct NodeCounter {
    NodeCounter() { ++liveNodes; ++totalAllocs; }
    NodeCounter(const NodeCounter&) { ++liveNodes; ++totalAllocs; }
    NodeCounter& operator=(const NodeCounter&) { return *this; }
    ~NodeCounter() { --liveNodes; }
};

template <typename T>
static T* newArray(int n) {
    ++liveArrays;
    return new T[n > 0 ? n : 1];
}

template <typename T>
static void deleteArray(T* p) {
    if (p != nullptr) {
        --liveArrays;
        delete[] p;
    }
}

// ===== Song struct and string helpers =====

struct Song {
    string id;
    string title;
    string artist;
    string album;
    string duration;
    string filePath;
    int plays;
    Song() : plays(0) {}
};

static string trim(const string& s) {
    size_t start = 0;
    while (start < s.size() && isspace(static_cast<unsigned char>(s[start]))) ++start;
    size_t end = s.size();
    while (end > start && isspace(static_cast<unsigned char>(s[end - 1]))) --end;
    return s.substr(start, end - start);
}

static string toLower(const string& s) {
    string out = s;
    for (size_t i = 0; i < out.size(); ++i) {
        out[i] = static_cast<char>(tolower(static_cast<unsigned char>(out[i])));
    }
    return out;
}

static bool containsText(const string& haystack, const string& needle) {
    if (needle.empty()) return true;
    return toLower(haystack).find(toLower(needle)) != string::npos;
}

static int toInt(const string& s, int fallback) {
    string t = trim(s);
    if (t.empty()) return fallback;
    int sign = 1;
    size_t i = 0;
    if (t[0] == '-') { sign = -1; i = 1; }
    long value = 0;
    for (; i < t.size(); ++i) {
        if (!isdigit(static_cast<unsigned char>(t[i]))) return fallback;
        value = value * 10 + (t[i] - '0');
        if (value > 1000000000L) return fallback;
    }
    return static_cast<int>(value * sign);
}

static string numToStr(long v) {
    ostringstream oss;
    oss << v;
    return oss.str();
}

// "m:ss" or "h:mm:ss" -> seconds
static int durationToSeconds(const string& d) {
    int total = 0;
    int part = 0;
    bool any = false;
    for (size_t i = 0; i < d.size(); ++i) {
        char c = d[i];
        if (isdigit(static_cast<unsigned char>(c))) {
            part = part * 10 + (c - '0');
            any = true;
        } else if (c == ':') {
            total = total * 60 + part;
            part = 0;
        } else {
            return 0;
        }
    }
    return any ? total * 60 + part : 0;
}

static string escapeJson(const string& s) {
    ostringstream oss;
    for (size_t i = 0; i < s.size(); ++i) {
        char c = s[i];
        switch (c) {
            case '"':  oss << "\\\""; break;
            case '\\': oss << "\\\\"; break;
            case '\b': oss << "\\b";  break;
            case '\f': oss << "\\f";  break;
            case '\n': oss << "\\n";  break;
            case '\r': oss << "\\r";  break;
            case '\t': oss << "\\t";  break;
            default:
                if (static_cast<unsigned char>(c) < 0x20) {
                    const char* hex = "0123456789abcdef";
                    oss << "\\u00" << hex[(c >> 4) & 0x0f] << hex[c & 0x0f];
                } else {
                    oss << c;
                }
        }
    }
    return oss.str();
}

static string songToJson(const Song& s) {
    ostringstream oss;
    oss << "{\"id\":\"" << escapeJson(s.id) << "\","
        << "\"title\":\"" << escapeJson(s.title) << "\","
        << "\"artist\":\"" << escapeJson(s.artist) << "\","
        << "\"album\":\"" << escapeJson(s.album) << "\","
        << "\"duration\":\"" << escapeJson(s.duration) << "\","
        << "\"filePath\":\"" << escapeJson(s.filePath) << "\","
        << "\"plays\":" << s.plays << "}";
    return oss.str();
}

// compare two songs by the chosen field: negative = a first, 0 = same, positive = b first
static int compareStr(const string& a, const string& b) {
    string x = toLower(a);
    string y = toLower(b);
    if (x < y) return -1;
    if (x > y) return 1;
    return 0;
}

static int compareSongs(const Song& a, const Song& b, const string& field) {
    if (field == "artist") {
        int c = compareStr(a.artist, b.artist);
        return c != 0 ? c : compareStr(a.title, b.title);
    }
    if (field == "album") {
        int c = compareStr(a.album, b.album);
        return c != 0 ? c : compareStr(a.title, b.title);
    }
    if (field == "duration") {
        return durationToSeconds(a.duration) - durationToSeconds(b.duration);
    }
    if (field == "plays") {
        return a.plays - b.plays;
    }
    if (field == "id") {
        return compareStr(a.id, b.id);
    }
    return compareStr(a.title, b.title);
}

// simple random number generator for shuffle
class RandomGen {
private:
    unsigned int state;
public:
    RandomGen() : state(static_cast<unsigned int>(time(nullptr)) ^ 0x9E3779B9u) {
        if (state == 0) state = 2463534242u;
    }
    unsigned int next() {
        unsigned int x = state;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        state = x;
        return x;
    }
    int nextInt(int boundExclusive) {
        return boundExclusive <= 0 ? 0 : static_cast<int>(next() % static_cast<unsigned int>(boundExclusive));
    }
};

// ===== Node for the singly linked list =====

struct SNode {
    NodeCounter tracker;
    Song data;
    SNode* next;
    explicit SNode(const Song& s) : data(s), next(nullptr) {}
};

// ===== Hash table (separate chaining): song ID -> node =====

struct HashEntry {
    NodeCounter tracker;
    string key;
    SNode* node;
    HashEntry* next;
    HashEntry(const string& k, SNode* n) : key(k), node(n), next(nullptr) {}
};

class SongHashTable {
private:
    HashEntry** buckets;
    int capacity;
    int count;
    int rehashCount;

    static unsigned long djb2(const string& s) {
        unsigned long h = 5381;
        for (size_t i = 0; i < s.size(); ++i) {
            h = ((h << 5) + h) + static_cast<unsigned char>(s[i]); // h * 33 + c
        }
        return h;
    }

    int getBucket(const string& key) const {
        return static_cast<int>(djb2(key) % static_cast<unsigned long>(capacity));
    }

    void allocBuckets(int cap) {
        capacity = cap;
        buckets = newArray<HashEntry*>(cap);
        for (int i = 0; i < cap; ++i) buckets[i] = nullptr;
    }

    // table is getting full, so make it 2x bigger and move every song again
    void rehash(int newCap) {
        HashEntry** old = buckets;
        int oldCap = capacity;
        allocBuckets(newCap);
        for (int i = 0; i < oldCap; ++i) {
            HashEntry* e = old[i];
            while (e != nullptr) {
                HashEntry* nxt = e->next;
                int b = getBucket(e->key);
                e->next = buckets[b];
                buckets[b] = e;
                e = nxt;
            }
        }
        deleteArray(old);
        ++rehashCount;
    }

public:
    SongHashTable() : buckets(nullptr), capacity(0), count(0), rehashCount(0) {
        allocBuckets(16);
    }
    ~SongHashTable() {
        clear();
        deleteArray(buckets);
    }
    SongHashTable(const SongHashTable&) = delete;
    SongHashTable& operator=(const SongHashTable&) = delete;

    void clear() {
        for (int i = 0; i < capacity; ++i) {
            HashEntry* e = buckets[i];
            while (e != nullptr) {
                HashEntry* nxt = e->next;
                delete e;
                e = nxt;
            }
            buckets[i] = nullptr;
        }
        count = 0;
    }

    int size() const { return count; }
    int getCapacity() const { return capacity; }

    SNode* get(const string& key) const {
        HashEntry* e = buckets[getBucket(key)];
        while (e != nullptr) {
            if (e->key == key) return e->node;
            e = e->next;
        }
        return nullptr;
    }

    void put(const string& key, SNode* node) {
        int b = getBucket(key);
        HashEntry* e = buckets[b];
        while (e != nullptr) {
            if (e->key == key) {
                e->node = node;
                return;
            }
            e = e->next;
        }
        HashEntry* entry = new HashEntry(key, node);
        entry->next = buckets[b]; // add at the front of the chain
        buckets[b] = entry;
        ++count;
        if (count * 4 > capacity * 3) { // load factor > 0.75
            rehash(capacity * 2);
        }
    }

    bool remove(const string& key) {
        int b = getBucket(key);
        HashEntry* prev = nullptr;
        HashEntry* e = buckets[b];
        while (e != nullptr) {
            if (e->key == key) {
                if (prev == nullptr) buckets[b] = e->next;
                else prev->next = e->next;
                delete e;
                --count;
                return true;
            }
            prev = e;
            e = e->next;
        }
        return false;
    }

    string summaryJson() const {
        int used = 0;
        int longest = 0;
        for (int i = 0; i < capacity; ++i) {
            int len = 0;
            for (HashEntry* e = buckets[i]; e != nullptr; e = e->next) ++len;
            if (len > 0) ++used;
            if (len > longest) longest = len;
        }
        ostringstream oss;
        oss << "{\"capacity\":" << capacity << ",\"size\":" << count
            << ",\"loadFactor\":" << (capacity > 0 ? static_cast<double>(count) / capacity : 0.0)
            << ",\"usedBuckets\":" << used << ",\"longestChain\":" << longest
            << ",\"rehashes\":" << rehashCount << "}";
        return oss.str();
    }

    string bucketsJson() const {
        ostringstream oss;
        oss << "[";
        for (int i = 0; i < capacity; ++i) {
            if (i > 0) oss << ",";
            oss << "[";
            bool first = true;
            for (HashEntry* e = buckets[i]; e != nullptr; e = e->next) {
                if (!first) oss << ",";
                oss << "{\"id\":\"" << escapeJson(e->key) << "\",\"title\":\"" << escapeJson(e->node->data.title) << "\"}";
                first = false;
            }
            oss << "]";
        }
        oss << "]";
        return oss.str();
    }

    int chainLength(const string& key) const {
        int steps = 0;
        for (HashEntry* e = buckets[getBucket(key)]; e != nullptr; e = e->next) {
            ++steps;
            if (e->key == key) return steps;
        }
        return steps;
    }

    int bucketIndex(const string& key) const { return getBucket(key); }
};

// ===== Singly linked list: main song library =====

class LibrarySLL {
private:
    SNode* head;
    SNode* tail;
    int count;
    SongHashTable index;
    long lastComparisons;

    long comparisons;
    string sortField;
    bool sortAsc;

    bool comesFirst(const SNode* a, const SNode* b) {
        ++comparisons;
        int c = compareSongs(a->data, b->data, sortField);
        return sortAsc ? c <= 0 : c >= 0; // "<=" keeps equal songs in the same order
    }

    SNode* merge(SNode* a, SNode* b) {
        SNode* result = nullptr;
        SNode** tailRef = &result;
        while (a != nullptr && b != nullptr) {
            if (comesFirst(a, b)) {
                *tailRef = a;
                a = a->next;
            } else {
                *tailRef = b;
                b = b->next;
            }
            tailRef = &((*tailRef)->next);
        }
        *tailRef = (a != nullptr) ? a : b;
        return result;
    }

    // find the middle (slow/fast pointer), sort both halves, then join them
    SNode* mergeSort(SNode* list) {
        if (list == nullptr || list->next == nullptr) return list;
        SNode* slow = list;
        SNode* fast = list->next;
        while (fast != nullptr && fast->next != nullptr) {
            slow = slow->next;
            fast = fast->next->next;
        }
        SNode* right = slow->next;
        slow->next = nullptr;
        return merge(mergeSort(list), mergeSort(right));
    }

public:
    LibrarySLL() : head(nullptr), tail(nullptr), count(0), lastComparisons(0),
                         comparisons(0), sortField("title"), sortAsc(true) {}
    ~LibrarySLL() { clear(); }
    LibrarySLL(const LibrarySLL&) = delete;
    LibrarySLL& operator=(const LibrarySLL&) = delete;

    void clear() {
        SNode* curr = head;
        while (curr != nullptr) {
            SNode* nxt = curr->next;
            delete curr;
            curr = nxt;
        }
        head = tail = nullptr;
        count = 0;
        index.clear();
    }

    int size() const { return count; }
    bool isEmpty() const { return head == nullptr; }
    SNode* first() const { return head; }
    const SongHashTable& hashIndex() const { return index; }

    // uses the hash table, so O(1) on average
    const Song* findById(const string& id) const {
        SNode* node = index.get(id);
        return node ? &node->data : nullptr;
    }
    SNode* findNode(const string& id) { return index.get(id); }

    // check duplicate with the hash table, then add after tail
    bool addTrack(const Song& s, string& errMsg) {
        return insertAt(s, -1, errMsg);
    }

    // pos < 0 or pos >= count appends at tail
    bool insertAt(const Song& s, int pos, string& errMsg) {
        if (s.id.empty() || s.title.empty()) {
            errMsg = "Song ID and Title are required.";
            return false;
        }
        if (index.get(s.id) != nullptr) {
            errMsg = "Duplicate Song ID '" + s.id + "' rejected (hash index hit).";
            return false;
        }
        SNode* node = new SNode(s);
        if (head == nullptr) {
            head = tail = node;
        } else if (pos == 0) {
            node->next = head;
            head = node;
        } else if (pos < 0 || pos >= count) {
            tail->next = node;
            tail = node;
        } else {
            SNode* prev = head;
            for (int i = 0; i < pos - 1 && prev->next != nullptr; ++i) prev = prev->next;
            node->next = prev->next;
            prev->next = node;
            if (node->next == nullptr) tail = node;
        }
        index.put(s.id, node);
        ++count;
        return true;
    }

    bool updateTrack(const string& id, const string& title,
                     const string& artist, const string& album,
                     const string& duration, Song& updatedOut, string& errMsg) {
        if (title.empty()) {
            errMsg = "Title cannot be empty.";
            return false;
        }
        SNode* node = index.get(id);
        if (node == nullptr) {
            errMsg = "Song ID '" + id + "' not found in Master Library.";
            return false;
        }
        node->data.title = title;
        node->data.artist = artist.empty() ? "Unknown Artist" : artist;
        node->data.album = album.empty() ? "Single" : album;
        node->data.duration = duration.empty() ? "0:00" : duration;
        updatedOut = node->data;
        return true;
    }

    // O(N) because we need the node before it
    bool deleteTrack(const string& id, Song& removedOut, int& posOut, string& errMsg) {
        if (isEmpty()) {
            errMsg = "Cannot delete: Master Library (SLL) is empty.";
            return false;
        }
        SNode* prev = nullptr;
        SNode* curr = head;
        int pos = 0;
        while (curr != nullptr && curr->data.id != id) {
            prev = curr;
            curr = curr->next;
            ++pos;
        }
        if (curr == nullptr) {
            errMsg = "Song ID '" + id + "' not found in Master Library (SLL).";
            return false;
        }
        if (prev == nullptr) head = curr->next;
        else prev->next = curr->next;
        if (curr == tail) tail = prev;
        removedOut = curr->data;
        posOut = pos;
        index.remove(id);
        delete curr;
        --count;
        return true;
    }

    long sortBy(const string& field, bool ascending) {
        comparisons = 0;
        sortField = field;
        sortAsc = ascending;
        head = mergeSort(head);
        tail = head;
        while (tail != nullptr && tail->next != nullptr) tail = tail->next;
        lastComparisons = comparisons;
        return comparisons;
    }

    string toJsonArray() const {
        ostringstream oss;
        oss << "[";
        bool first = true;
        for (SNode* curr = head; curr != nullptr; curr = curr->next) {
            if (!first) oss << ",";
            oss << songToJson(curr->data);
            first = false;
        }
        oss << "]";
        return oss.str();
    }

    string searchToJsonArray(const string& query, int& matchCount) const {
        ostringstream oss;
        oss << "[";
        bool first = true;
        matchCount = 0;
        for (SNode* curr = head; curr != nullptr; curr = curr->next) {
            const Song& s = curr->data;
            if (containsText(s.id, query) || containsText(s.title, query) ||
                containsText(s.artist, query) || containsText(s.album, query)) {
                if (!first) oss << ",";
                oss << songToJson(s);
                first = false;
                ++matchCount;
            }
        }
        oss << "]";
        return oss.str();
    }
};

// ===== Doubly linked list: one playlist =====

struct DNode {
    NodeCounter tracker;
    Song data;
    DNode* prev;
    DNode* next;
    explicit DNode(const Song& s) : data(s), prev(nullptr), next(nullptr) {}
};

class PlaylistDLL {
private:
    DNode* head;
    DNode* tail;
    DNode* current;
    int count;

    DNode* findNode(const string& id) const {
        for (DNode* n = head; n != nullptr; n = n->next) {
            if (n->data.id == id) return n;
        }
        return nullptr;
    }

    void unlink(DNode* target) {
        if (target->prev != nullptr) target->prev->next = target->next;
        else head = target->next;
        if (target->next != nullptr) target->next->prev = target->prev;
        else tail = target->prev;
        target->prev = target->next = nullptr;
    }

    // put the node at index pos (starting from 0)
    void linkAt(DNode* node, int pos) {
        if (head == nullptr) {
            head = tail = node;
            return;
        }
        if (pos <= 0) {
            node->next = head;
            head->prev = node;
            head = node;
            return;
        }
        DNode* before = head;
        for (int i = 0; i < pos - 1 && before->next != nullptr; ++i) before = before->next;
        node->prev = before;
        node->next = before->next;
        if (before->next != nullptr) before->next->prev = node;
        else tail = node;
        before->next = node;
    }

public:
    PlaylistDLL() : head(nullptr), tail(nullptr), current(nullptr), count(0) {}
    ~PlaylistDLL() { clear(); }
    PlaylistDLL(const PlaylistDLL&) = delete;
    PlaylistDLL& operator=(const PlaylistDLL&) = delete;

    void clear() {
        DNode* curr = head;
        while (curr != nullptr) {
            DNode* nxt = curr->next;
            delete curr;
            curr = nxt;
        }
        head = tail = current = nullptr;
        count = 0;
    }

    int size() const { return count; }
    bool isEmpty() const { return head == nullptr; }
    DNode* first() const { return head; }
    const Song* getCurrent() const { return current ? &current->data : nullptr; }
    bool contains(const string& id) const { return findNode(id) != nullptr; }

    int indexOf(const string& id) const {
        int i = 0;
        for (DNode* n = head; n != nullptr; n = n->next, ++i) {
            if (n->data.id == id) return i;
        }
        return -1;
    }

    bool addTrack(const Song& s, string& errMsg) { return insertAt(s, -1, errMsg); }

    bool insertAt(const Song& s, int pos, string& errMsg) {
        if (contains(s.id)) {
            errMsg = "'" + s.title + "' is already in this playlist (DLL).";
            return false;
        }
        DNode* node = new DNode(s);
        linkAt(node, (pos < 0 || pos > count) ? count : pos);
        if (current == nullptr) current = node;
        ++count;
        return true;
    }

    bool removeTrack(const string& id, Song& removedOut, int& posOut, string& errMsg) {
        if (isEmpty()) {
            errMsg = "Cannot remove: playlist (DLL) is empty.";
            return false;
        }
        DNode* target = findNode(id);
        if (target == nullptr) {
            errMsg = "Song ID '" + id + "' not found in playlist (DLL).";
            return false;
        }
        posOut = indexOf(id);
        removedOut = target->data;
        if (current == target) {
            current = (target->next != nullptr) ? target->next : target->prev;
        }
        unlink(target);
        delete target;
        --count;
        return true;
    }

    bool selectTrack(const string& id, Song& selectedOut, string& errMsg) {
        DNode* node = findNode(id);
        if (node == nullptr) {
            errMsg = isEmpty() ? "Playlist (DLL) is empty." : "Song ID '" + id + "' not found in playlist (DLL).";
            return false;
        }
        current = node;
        selectedOut = current->data;
        return true;
    }

    bool nextTrack(Song& nextOut, string& errMsg) {
        if (current == nullptr) {
            errMsg = "Playlist (DLL) is empty.";
            return false;
        }
        if (current->next == nullptr) {
            errMsg = "Reached the end of the playlist (current->next is NULL).";
            return false;
        }
        current = current->next;
        nextOut = current->data;
        return true;
    }

    bool prevTrack(Song& prevOut, string& errMsg) {
        if (current == nullptr) {
            errMsg = "Playlist (DLL) is empty.";
            return false;
        }
        if (current->prev == nullptr) {
            errMsg = "Already at the start of the playlist (current->prev is NULL).";
            return false;
        }
        current = current->prev;
        prevOut = current->data;
        return true;
    }

    // move a song by changing prev/next pointers
    bool moveTrack(const string& id, int newPos, string& errMsg) {
        DNode* node = findNode(id);
        if (node == nullptr) {
            errMsg = "Song ID '" + id + "' not found in playlist (DLL).";
            return false;
        }
        if (newPos < 0) newPos = 0;
        if (newPos > count - 1) newPos = count - 1;
        unlink(node);
        linkAt(node, newPos);
        return true;
    }

    // Fisher-Yates: shuffle node pointers in an array, then link them again
    void shuffle(RandomGen& rng) {
        if (count < 2) return;
        DNode** arr = newArray<DNode*>(count);
        int i = 0;
        for (DNode* n = head; n != nullptr; n = n->next) arr[i++] = n;
        for (int k = count - 1; k > 0; --k) {
            int j = rng.nextInt(k + 1);
            DNode* tmp = arr[k];
            arr[k] = arr[j];
            arr[j] = tmp;
        }
        for (int k = 0; k < count; ++k) {
            arr[k]->prev = (k > 0) ? arr[k - 1] : nullptr;
            arr[k]->next = (k < count - 1) ? arr[k + 1] : nullptr;
        }
        head = arr[0];
        tail = arr[count - 1];
        deleteArray(arr);
    }

    void updateSongInfo(const Song& updated) {
        for (DNode* n = head; n != nullptr; n = n->next) {
            if (n->data.id == updated.id) n->data = updated;
        }
    }

    string toJsonArray() const {
        ostringstream oss;
        oss << "[";
        bool first = true;
        for (DNode* n = head; n != nullptr; n = n->next) {
            if (!first) oss << ",";
            oss << songToJson(n->data);
            first = false;
        }
        oss << "]";
        return oss.str();
    }

    string firstIdsJson(int limit) const {
        ostringstream oss;
        oss << "[";
        int i = 0;
        for (DNode* n = head; n != nullptr && i < limit; n = n->next, ++i) {
            if (i > 0) oss << ",";
            oss << "\"" << escapeJson(n->data.id) << "\"";
        }
        oss << "]";
        return oss.str();
    }
};

// ===== List of lists: all the playlists =====

struct PlaylistNode {
    NodeCounter tracker;
    string name;
    PlaylistDLL list;
    PlaylistNode* next;
    explicit PlaylistNode(const string& n) : name(n), next(nullptr) {}
};

class AllPlaylists {
private:
    PlaylistNode* head;
    PlaylistNode* tail;
    PlaylistNode* active;
    int count;

public:
    static const char* defaultName() { return "My Playlist"; }

    AllPlaylists() : head(nullptr), tail(nullptr), active(nullptr), count(0) {
        makeDefaultIfEmpty();
    }
    ~AllPlaylists() { clearAll(); }
    AllPlaylists(const AllPlaylists&) = delete;
    AllPlaylists& operator=(const AllPlaylists&) = delete;

    void clearAll() {
        PlaylistNode* curr = head;
        while (curr != nullptr) {
            PlaylistNode* nxt = curr->next;
            delete curr; // PlaylistDLL destructor frees its DNodes
            curr = nxt;
        }
        head = tail = active = nullptr;
        count = 0;
    }

    void makeDefaultIfEmpty() {
        if (head == nullptr) {
            string err;
            create(defaultName(), err);
        }
        if (active == nullptr) active = head;
    }

    int size() const { return count; }
    PlaylistNode* first() const { return head; }
    PlaylistDLL& activeList() { return active->list; }
    const PlaylistDLL& activeList() const { return active->list; }
    const string& activeName() const { return active->name; }

    PlaylistNode* find(const string& name) const {
        string key = toLower(trim(name));
        for (PlaylistNode* p = head; p != nullptr; p = p->next) {
            if (toLower(p->name) == key) return p;
        }
        return nullptr;
    }

    PlaylistNode* create(const string& rawName, string& errMsg) {
        string name = trim(rawName);
        if (name.empty()) {
            errMsg = "Playlist name cannot be empty.";
            return nullptr;
        }
        if (find(name) != nullptr) {
            errMsg = "A playlist named '" + name + "' already exists.";
            return nullptr;
        }
        PlaylistNode* node = new PlaylistNode(name);
        if (head == nullptr) head = tail = node;
        else {
            tail->next = node;
            tail = node;
        }
        ++count;
        if (active == nullptr) active = node;
        return node;
    }

    bool switchTo(const string& name, string& errMsg) {
        PlaylistNode* p = find(name);
        if (p == nullptr) {
            errMsg = "Playlist '" + name + "' not found.";
            return false;
        }
        active = p;
        return true;
    }

    bool rename(const string& oldName, const string& newName, string& errMsg) {
        PlaylistNode* p = find(oldName);
        string nn = trim(newName);
        if (p == nullptr) {
            errMsg = "Playlist '" + oldName + "' not found.";
            return false;
        }
        if (nn.empty()) {
            errMsg = "Playlist name cannot be empty.";
            return false;
        }
        PlaylistNode* clash = find(nn);
        if (clash != nullptr && clash != p) {
            errMsg = "A playlist named '" + nn + "' already exists.";
            return false;
        }
        p->name = nn;
        return true;
    }

    bool remove(const string& name, string& errMsg) {
        if (count <= 1) {
            errMsg = "You need at least one playlist.";
            return false;
        }
        PlaylistNode* prev = nullptr;
        PlaylistNode* curr = head;
        string key = toLower(trim(name));
        while (curr != nullptr && toLower(curr->name) != key) {
            prev = curr;
            curr = curr->next;
        }
        if (curr == nullptr) {
            errMsg = "Playlist '" + name + "' not found.";
            return false;
        }
        if (prev == nullptr) head = curr->next;
        else prev->next = curr->next;
        if (curr == tail) tail = prev;
        if (active == curr) active = head;
        delete curr;
        --count;
        return true;
    }

    void syncAll(const Song& updated) {
        for (PlaylistNode* p = head; p != nullptr; p = p->next) p->list.updateSongInfo(updated);
    }

    // remove song from all playlists and remember which ones it was in (for undo)
    string removeFromAll(const string& id) {
        string memberships;
        for (PlaylistNode* p = head; p != nullptr; p = p->next) {
            Song ignored;
            int pos = 0;
            string err;
            if (p->list.removeTrack(id, ignored, pos, err)) {
                memberships += p->name + "\t" + numToStr(pos) + "\n";
            }
        }
        return memberships;
    }

    string toJson() const {
        ostringstream oss;
        oss << "[";
        bool first = true;
        for (PlaylistNode* p = head; p != nullptr; p = p->next) {
            if (!first) oss << ",";
            oss << "{\"name\":\"" << escapeJson(p->name) << "\","
                << "\"count\":" << p->list.size() << ","
                << "\"active\":" << (p == active ? "true" : "false") << ","
                << "\"coverIds\":" << p->list.firstIdsJson(4) << "}";
            first = false;
        }
        oss << "]";
        return oss.str();
    }
};

// ===== Circular linked list: repeat loop =====

struct CNode {
    NodeCounter tracker;
    Song data;
    CNode* next;
    explicit CNode(const Song& s) : data(s), next(nullptr) {}
};

class RepeatLoopCLL {
private:
    CNode* head;
    CNode* tail;
    CNode* current;
    int count;

public:
    RepeatLoopCLL() : head(nullptr), tail(nullptr), current(nullptr), count(0) {}
    ~RepeatLoopCLL() { clear(); }
    RepeatLoopCLL(const RepeatLoopCLL&) = delete;
    RepeatLoopCLL& operator=(const RepeatLoopCLL&) = delete;

    void clear() {
        if (head == nullptr) return;
        tail->next = nullptr; // break the circle first so the loop below ends
        CNode* curr = head;
        while (curr != nullptr) {
            CNode* nxt = curr->next;
            delete curr;
            curr = nxt;
        }
        head = tail = current = nullptr;
        count = 0;
    }

    int size() const { return count; }
    bool isEmpty() const { return head == nullptr; }
    CNode* first() const { return head; }
    const Song* getCurrent() const { return current ? &current->data : nullptr; }

    bool contains(const string& id) const {
        if (head == nullptr) return false;
        CNode* curr = head;
        do {
            if (curr->data.id == id) return true;
            curr = curr->next;
        } while (curr != head);
        return false;
    }

    bool addTrack(const Song& s, string& errMsg) {
        if (contains(s.id)) {
            errMsg = "'" + s.title + "' is already in the Repeat Loop (CLL).";
            return false;
        }
        CNode* node = new CNode(s);
        if (head == nullptr) {
            head = tail = current = node;
            node->next = head; // tail->next == head
        } else {
            tail->next = node;
            tail = node;
            tail->next = head; // keep it circular
        }
        ++count;
        return true;
    }

    bool removeTrack(const string& id, Song& removedOut, string& errMsg) {
        if (isEmpty()) {
            errMsg = "Cannot remove: Repeat Loop (CLL) is empty.";
            return false;
        }
        CNode* prev = tail;
        CNode* target = head;
        bool found = false;
        do {
            if (target->data.id == id) {
                found = true;
                break;
            }
            prev = target;
            target = target->next;
        } while (target != head);

        if (!found) {
            errMsg = "Song ID '" + id + "' not found in Repeat Loop (CLL).";
            return false;
        }
        removedOut = target->data;
        if (head == tail) {
            head = tail = current = nullptr;
        } else {
            if (current == target) current = target->next;
            if (target == head) {
                head = head->next;
                tail->next = head;
            } else if (target == tail) {
                tail = prev;
                tail->next = head;
            } else {
                prev->next = target->next;
            }
        }
        delete target;
        --count;
        return true;
    }

    bool selectTrack(const string& id, Song& selectedOut, string& errMsg) {
        if (isEmpty()) {
            errMsg = "Repeat Loop (CLL) is empty.";
            return false;
        }
        CNode* curr = head;
        do {
            if (curr->data.id == id) {
                current = curr;
                selectedOut = current->data;
                return true;
            }
            curr = curr->next;
        } while (curr != head);
        errMsg = "Song ID '" + id + "' not found in Repeat Loop (CLL).";
        return false;
    }

    bool nextLoop(Song& nextOut, bool& wrappedOut, string& errMsg) {
        if (current == nullptr) {
            errMsg = "Repeat Loop (CLL) is empty.";
            return false;
        }
        wrappedOut = (current == tail);
        current = current->next; // after tail we come back to head
        nextOut = current->data;
        return true;
    }

    void updateSongInfo(const Song& updated) {
        if (head == nullptr) return;
        CNode* curr = head;
        do {
            if (curr->data.id == updated.id) curr->data = updated;
            curr = curr->next;
        } while (curr != head);
    }

    string toJsonArray() const {
        ostringstream oss;
        oss << "[";
        if (head != nullptr) {
            CNode* curr = head;
            bool first = true;
            do {
                if (!first) oss << ",";
                oss << songToJson(curr->data);
                first = false;
                curr = curr->next;
            } while (curr != head);
        }
        oss << "]";
        return oss.str();
    }
};

// ===== Queue (FIFO): Up Next =====

struct QNode {
    NodeCounter tracker;
    Song data;
    QNode* next;
    explicit QNode(const Song& s) : data(s), next(nullptr) {}
};

class UpNextQueue {
private:
    QNode* front;
    QNode* rear;
    int count;

public:
    UpNextQueue() : front(nullptr), rear(nullptr), count(0) {}
    ~UpNextQueue() { clear(); }
    UpNextQueue(const UpNextQueue&) = delete;
    UpNextQueue& operator=(const UpNextQueue&) = delete;

    void clear() {
        QNode* curr = front;
        while (curr != nullptr) {
            QNode* nxt = curr->next;
            delete curr;
            curr = nxt;
        }
        front = rear = nullptr;
        count = 0;
    }

    int size() const { return count; }
    bool isEmpty() const { return front == nullptr; }
    QNode* first() const { return front; }

    void enqueue(const Song& s) {
        QNode* node = new QNode(s);
        if (rear == nullptr) front = rear = node;
        else {
            rear->next = node;
            rear = node;
        }
        ++count;
    }

    bool dequeue(Song& out, string& errMsg) {
        if (isEmpty()) {
            errMsg = "Cannot dequeue: Up Next Queue (FIFO) is empty.";
            return false;
        }
        QNode* target = front;
        out = target->data;
        front = front->next;
        if (front == nullptr) rear = nullptr;
        delete target;
        --count;
        return true;
    }

    // remove the node at index pos
    bool removeAt(int pos, Song& removedOut, string& errMsg) {
        if (pos < 0 || pos >= count) {
            errMsg = "Queue position out of range.";
            return false;
        }
        QNode* prev = nullptr;
        QNode* curr = front;
        for (int i = 0; i < pos; ++i) {
            prev = curr;
            curr = curr->next;
        }
        if (prev == nullptr) front = curr->next;
        else prev->next = curr->next;
        if (curr == rear) rear = prev;
        removedOut = curr->data;
        delete curr;
        --count;
        return true;
    }

    void removeById(const string& id) {
        QNode* prev = nullptr;
        QNode* curr = front;
        while (curr != nullptr) {
            if (curr->data.id == id) {
                QNode* target = curr;
                curr = curr->next;
                if (prev == nullptr) front = curr;
                else prev->next = curr;
                if (target == rear) rear = prev;
                delete target;
                --count;
            } else {
                prev = curr;
                curr = curr->next;
            }
        }
    }

    void updateSongInfo(const Song& updated) {
        for (QNode* n = front; n != nullptr; n = n->next) {
            if (n->data.id == updated.id) n->data = updated;
        }
    }

    string toJsonArray() const {
        ostringstream oss;
        oss << "[";
        bool first = true;
        for (QNode* n = front; n != nullptr; n = n->next) {
            if (!first) oss << ",";
            oss << songToJson(n->data);
            first = false;
        }
        oss << "]";
        return oss.str();
    }
};

// ===== Stack (LIFO): recently played, undo, redo =====

struct UndoAction {
    string actionType; // "PLAY", "DELETE_LIB", "REMOVE_PL", "REMOVE_CLL"
    Song song;
    string context;    // playlist name / memberships needed to restore
    int position;      // where it was in the list
    UndoAction() : position(-1) {}
};

struct StNode {
    NodeCounter tracker;
    UndoAction entry;
    StNode* next;
    explicit StNode(const UndoAction& a) : entry(a), next(nullptr) {}
};

class LinkedStack {
private:
    StNode* top;
    int count;

public:
    LinkedStack() : top(nullptr), count(0) {}
    ~LinkedStack() { clear(); }
    LinkedStack(const LinkedStack&) = delete;
    LinkedStack& operator=(const LinkedStack&) = delete;

    void clear() {
        StNode* curr = top;
        while (curr != nullptr) {
            StNode* nxt = curr->next;
            delete curr;
            curr = nxt;
        }
        top = nullptr;
        count = 0;
    }

    int size() const { return count; }
    bool isEmpty() const { return top == nullptr; }
    StNode* topNode() const { return top; }

    void push(const UndoAction& act) {
        StNode* node = new StNode(act);
        node->next = top;
        top = node;
        ++count;
    }

    void push(const string& actionType, const Song& s) {
        UndoAction act;
        act.actionType = actionType;
        act.song = s;
        push(act);
    }

    bool pop(UndoAction& out, string& errMsg, const string& stackName) {
        if (isEmpty()) {
            errMsg = stackName + " (LIFO Stack) is empty.";
            return false;
        }
        StNode* target = top;
        out = target->entry;
        top = top->next;
        delete target;
        --count;
        return true;
    }

    void updateSongInfo(const Song& updated) {
        for (StNode* n = top; n != nullptr; n = n->next) {
            if (n->entry.song.id == updated.id) n->entry.song = updated;
        }
    }

    string songsToJsonArray() const {
        ostringstream oss;
        oss << "[";
        bool first = true;
        for (StNode* n = top; n != nullptr; n = n->next) {
            if (!first) oss << ",";
            oss << songToJson(n->entry.song);
            first = false;
        }
        oss << "]";
        return oss.str();
    }

    string actionsToJsonArray() const {
        ostringstream oss;
        oss << "[";
        bool first = true;
        for (StNode* n = top; n != nullptr; n = n->next) {
            if (!first) oss << ",";
            oss << "{\"actionType\":\"" << escapeJson(n->entry.actionType) << "\","
                << "\"song\":" << songToJson(n->entry.song) << "}";
            first = false;
        }
        oss << "]";
        return oss.str();
    }
};

// ===== BST: group songs by artist or album =====

struct GroupSong {
    NodeCounter tracker;
    Song data;
    GroupSong* next;
    explicit GroupSong(const Song& s) : data(s), next(nullptr) {}
};

struct BSTNode {
    NodeCounter tracker;
    string key;    // lowercase, used for ordering
    string label;  // display text
    GroupSong* head;
    GroupSong* tail;
    int count;
    BSTNode* left;
    BSTNode* right;
    BSTNode(const string& k, const string& l)
        : key(k), label(l), head(nullptr), tail(nullptr), count(0), left(nullptr), right(nullptr) {}
};

class GroupBST {
private:
    BSTNode* root;
    int nodeCount;
    long comparisons;

    static void destroy(BSTNode* n) {
        if (n == nullptr) return;
        destroy(n->left);
        destroy(n->right);
        GroupSong* g = n->head;
        while (g != nullptr) {
            GroupSong* nxt = g->next;
            delete g;
            g = nxt;
        }
        delete n;
    }

    static int heightOf(const BSTNode* n) {
        if (n == nullptr) return 0;
        int l = heightOf(n->left);
        int r = heightOf(n->right);
        return 1 + (l > r ? l : r);
    }

    static void inorder(const BSTNode* n, ostringstream& oss, bool& first) {
        if (n == nullptr) return;
        inorder(n->left, oss, first);
        if (!first) oss << ",";
        first = false;
        oss << "{\"key\":\"" << escapeJson(n->label) << "\",\"count\":" << n->count << ",\"songs\":[";
        bool f2 = true;
        for (GroupSong* g = n->head; g != nullptr; g = g->next) {
            if (!f2) oss << ",";
            oss << songToJson(g->data);
            f2 = false;
        }
        oss << "]}";
        inorder(n->right, oss, first);
    }

    static void treeJson(const BSTNode* n, ostringstream& oss, int depth) {
        if (n == nullptr || depth > 12) {
            oss << "null";
            return;
        }
        oss << "{\"key\":\"" << escapeJson(n->label) << "\",\"count\":" << n->count << ",\"left\":";
        treeJson(n->left, oss, depth + 1);
        oss << ",\"right\":";
        treeJson(n->right, oss, depth + 1);
        oss << "}";
    }

public:
    GroupBST() : root(nullptr), nodeCount(0), comparisons(0) {}
    ~GroupBST() { destroy(root); }
    GroupBST(const GroupBST&) = delete;
    GroupBST& operator=(const GroupBST&) = delete;

    // insert using a loop (no recursion), O(height)
    void insert(const string& rawLabel, const Song& s) {
        string label = rawLabel.empty() ? "Unknown" : rawLabel;
        string key = toLower(label);
        BSTNode** link = &root;
        while (*link != nullptr) {
            ++comparisons;
            if (key == (*link)->key) break;
            link = (key < (*link)->key) ? &((*link)->left) : &((*link)->right);
        }
        if (*link == nullptr) {
            *link = new BSTNode(key, label);
            ++nodeCount;
        }
        BSTNode* n = *link;
        GroupSong* g = new GroupSong(s);
        if (n->tail == nullptr) n->head = n->tail = g;
        else {
            n->tail->next = g;
            n->tail = g;
        }
        ++n->count;
    }

    int size() const { return nodeCount; }
    int height() const { return heightOf(root); }
    long comparisonCount() const { return comparisons; }

    string groupsJson() const {
        ostringstream oss;
        oss << "[";
        bool first = true;
        inorder(root, oss, first);
        oss << "]";
        return oss.str();
    }

    string treeJsonStr() const {
        ostringstream oss;
        treeJson(root, oss, 0);
        return oss.str();
    }
};

// ===== Max-heap: most played songs =====

struct HeapItem {
    int plays;
    const Song* song;
};

class MaxHeap {
private:
    HeapItem* arr;
    int count;

    static bool higher(const HeapItem& a, const HeapItem& b) {
        if (a.plays != b.plays) return a.plays > b.plays;
        return compareStr(a.song->title, b.song->title) < 0; // tie: alphabetical first
    }

    void moveDown(int i) {
        while (true) {
            int largest = i;
            int l = 2 * i + 1;
            int r = 2 * i + 2;
            if (l < count && higher(arr[l], arr[largest])) largest = l;
            if (r < count && higher(arr[r], arr[largest])) largest = r;
            if (largest == i) return;
            HeapItem tmp = arr[i];
            arr[i] = arr[largest];
            arr[largest] = tmp;
            i = largest;
        }
    }

public:
    explicit MaxHeap(int capacity) : arr(newArray<HeapItem>(capacity)), count(0) {}
    ~MaxHeap() { deleteArray(arr); }
    MaxHeap(const MaxHeap&) = delete;
    MaxHeap& operator=(const MaxHeap&) = delete;

    void append(int plays, const Song* s) {
        arr[count].plays = plays;
        arr[count].song = s;
        ++count;
    }

    // build the heap from the bottom up, O(N)
    void heapify() {
        for (int i = count / 2 - 1; i >= 0; --i) moveDown(i);
    }

    bool removeMax(HeapItem& out) {
        if (count == 0) return false;
        out = arr[0];
        arr[0] = arr[count - 1];
        --count;
        moveDown(0);
        return true;
    }

    int size() const { return count; }

    string arrayJson() const {
        ostringstream oss;
        oss << "[";
        for (int i = 0; i < count; ++i) {
            if (i > 0) oss << ",";
            oss << "{\"id\":\"" << escapeJson(arr[i].song->id) << "\",\"title\":\""
                << escapeJson(arr[i].song->title) << "\",\"plays\":" << arr[i].plays << "}";
        }
        oss << "]";
        return oss.str();
    }
};

// ===== Saving / loading helpers =====

static string escapeField(const string& s) {
    string out;
    for (size_t i = 0; i < s.size(); ++i) {
        char c = s[i];
        if (c == '\\') out += "\\\\";
        else if (c == '\t') out += "\\t";
        else if (c == '\n') out += "\\n";
        else if (c == '\r') out += "\\r";
        else out += c;
    }
    return out;
}

// split one saved line on tabs
static int splitFields(const string& line, string parts[], int maxParts) {
    int idx = 0;
    string cur;
    for (size_t i = 0; i < line.size(); ++i) {
        char c = line[i];
        if (c == '\\' && i + 1 < line.size()) {
            char n = line[++i];
            if (n == 't') cur += '\t';
            else if (n == 'n') cur += '\n';
            else if (n == 'r') cur += '\r';
            else cur += n;
        } else if (c == '\t') {
            if (idx < maxParts) parts[idx++] = cur;
            cur.clear();
        } else {
            cur += c;
        }
    }
    if (idx < maxParts) parts[idx++] = cur;
    return idx;
}

static int splitPipe(const string& line, string parts[], int maxParts) {
    int idx = 0;
    size_t start = 0;
    while (idx < maxParts - 1) {
        size_t pos = line.find('|', start);
        if (pos == string::npos) break;
        parts[idx++] = line.substr(start, pos - start);
        start = pos + 1;
    }
    if (start <= line.size() && idx < maxParts) parts[idx++] = line.substr(start);
    return idx;
}

// ===== Engine: runs the commands and builds the JSON reply =====

class MusicEngine {
private:
    LibrarySLL library;
    AllPlaylists playlists;
    RepeatLoopCLL loopList;
    UpNextQueue playQueue;
    LinkedStack historyStack;
    LinkedStack undoStack;
    LinkedStack redoStack;
    RandomGen rng;

    PlaylistDLL& pl() { return playlists.activeList(); }

    string memoryJson() const {
        ostringstream oss;
        oss << "{\"liveNodes\":" << liveNodes << ",\"totalAllocs\":" << totalAllocs
            << ",\"liveArrays\":" << liveArrays << "}";
        return oss.str();
    }

    string buildResponse(bool ok, const string& message,
                              const string& dsName, const string& opDesc,
                              const string& complexity,
                              const string& extraFieldsJson = "") const {
        const PlaylistDLL& active = playlists.activeList();
        ostringstream oss;
        oss << "{\"ok\":" << (ok ? "true" : "false") << ","
            << "\"message\":\"" << escapeJson(message) << "\","
            << "\"dsaTrace\":{"
            << "\"structure\":\"" << escapeJson(dsName) << "\","
            << "\"operation\":\"" << escapeJson(opDesc) << "\","
            << "\"complexity\":\"" << escapeJson(complexity) << "\""
            << "},"
            << "\"counts\":{"
            << "\"library\":" << library.size() << ","
            << "\"playlist\":" << active.size() << ","
            << "\"playlists\":" << playlists.size() << ","
            << "\"loop\":" << loopList.size() << ","
            << "\"queue\":" << playQueue.size() << ","
            << "\"history\":" << historyStack.size() << ","
            << "\"undo\":" << undoStack.size() << ","
            << "\"redo\":" << redoStack.size()
            << "},"
            << "\"activePlaylist\":\"" << escapeJson(playlists.activeName()) << "\","
            << "\"playlists\":" << playlists.toJson() << ","
            << "\"currentPlaylistId\":\"" << (active.getCurrent() ? escapeJson(active.getCurrent()->id) : "") << "\","
            << "\"currentLoopId\":\"" << (loopList.getCurrent() ? escapeJson(loopList.getCurrent()->id) : "") << "\","
            << "\"library\":" << library.toJsonArray() << ","
            << "\"playlist\":" << active.toJsonArray() << ","
            << "\"loopList\":" << loopList.toJsonArray() << ","
            << "\"queue\":" << playQueue.toJsonArray() << ","
            << "\"history\":" << historyStack.songsToJsonArray() << ","
            << "\"undoStack\":" << undoStack.actionsToJsonArray() << ","
            << "\"redoStack\":" << redoStack.actionsToJsonArray() << ","
            << "\"hashInfo\":" << library.hashIndex().summaryJson() << ","
            << "\"mem\":" << memoryJson();
        if (!extraFieldsJson.empty()) oss << "," << extraFieldsJson;
        oss << "}";
        return oss.str();
    }

    string simpleReply(bool ok, const string& message) const {
        return string("{\"ok\":") + (ok ? "true" : "false") + ",\"message\":\"" + escapeJson(message) + "\"}";
    }

    // plays++ and push the song on the recently played stack
    Song recordPlay(const Song& s) {
        Song played = s;
        SNode* node = library.findNode(s.id);
        if (node != nullptr) {
            ++node->data.plays;
            played = node->data;
        }
        historyStack.push("PLAY", played);
        return played;
    }

    string playResponse(const Song& played, const string& msg, const string& ds,
                             const string& op, const string& cx, const string& more = "") const {
        ostringstream extra;
        extra << "\"activeTrack\":" << songToJson(played);
        if (!more.empty()) extra << "," << more;
        return buildResponse(true, msg, ds, op, cx, extra.str());
    }

    // these are used by the normal commands and also by undo/redo

    bool deleteFromLibrary(const string& id, Song& removed, string& err) {
        int pos = 0;
        if (!library.deleteTrack(id, removed, pos, err)) return false;
        string memberships = playlists.removeFromAll(id);
        Song ignored;
        string ignoredErr;
        if (loopList.removeTrack(id, ignored, ignoredErr)) memberships += "#CLL\n";
        playQueue.removeById(id);
        UndoAction act;
        act.actionType = "DELETE_LIB";
        act.song = removed;
        act.context = memberships;
        act.position = pos;
        undoStack.push(act);
        return true;
    }

    bool removeFromPlaylist(const string& id, Song& removed, string& err) {
        int pos = 0;
        if (!pl().removeTrack(id, removed, pos, err)) return false;
        UndoAction act;
        act.actionType = "REMOVE_PL";
        act.song = removed;
        act.context = playlists.activeName();
        act.position = pos;
        undoStack.push(act);
        return true;
    }

    bool removeFromLoop(const string& id, Song& removed, string& err) {
        if (!loopList.removeTrack(id, removed, err)) return false;
        UndoAction act;
        act.actionType = "REMOVE_CLL";
        act.song = removed;
        undoStack.push(act);
        return true;
    }

    bool restore(const UndoAction& act, string& err) {
        if (act.actionType == "DELETE_LIB") {
            if (!library.insertAt(act.song, act.position, err)) return false;
            // put it back in the playlists and loop it was in
            istringstream lines(act.context);
            string line;
            while (getline(lines, line)) {
                if (line == "#CLL") {
                    string e;
                    loopList.addTrack(act.song, e);
                    continue;
                }
                size_t tab = line.rfind('\t');
                string name = tab == string::npos ? line : line.substr(0, tab);
                int pos = tab == string::npos ? -1 : toInt(line.substr(tab + 1), -1);
                PlaylistNode* p = playlists.find(name);
                if (p != nullptr) {
                    string e;
                    p->list.insertAt(act.song, pos, e);
                }
            }
            return true;
        }
        if (library.findById(act.song.id) == nullptr) {
            string e;
            library.addTrack(act.song, e);
        }
        if (act.actionType == "REMOVE_PL") {
            PlaylistNode* p = playlists.find(act.context);
            PlaylistDLL& target = p ? p->list : pl();
            return target.insertAt(act.song, act.position, err);
        }
        if (act.actionType == "REMOVE_CLL") {
            return loopList.addTrack(act.song, err);
        }
        err = "Unknown action " + act.actionType;
        return false;
    }

    void resetAll() {
        library.clear();
        playlists.clearAll();
        playlists.makeDefaultIfEmpty();
        loopList.clear();
        playQueue.clear();
        historyStack.clear();
        undoStack.clear();
        redoStack.clear();
    }

    // save / load

    bool saveTo(const string& path, string& err, int& linesOut) {
        string tmp = path + ".tmp";
        ofstream out(tmp.c_str(), ios::out | ios::trunc | ios::binary);
        if (!out) {
            err = "Cannot open '" + tmp + "' for writing.";
            return false;
        }
        int lines = 0;
        out << "HYPERNODE_V1\n";
        for (SNode* n = library.first(); n != nullptr; n = n->next) {
            const Song& s = n->data;
            out << "LIB\t" << escapeField(s.id) << "\t" << escapeField(s.title) << "\t"
                << escapeField(s.artist) << "\t" << escapeField(s.album) << "\t"
                << escapeField(s.duration) << "\t" << escapeField(s.filePath) << "\t" << s.plays << "\n";
            ++lines;
        }
        for (PlaylistNode* p = playlists.first(); p != nullptr; p = p->next) {
            const Song* cur = p->list.getCurrent();
            out << "PLAYLIST\t" << escapeField(p->name) << "\t"
                << (p->name == playlists.activeName() ? 1 : 0) << "\t"
                << escapeField(cur ? cur->id : "") << "\n";
            for (DNode* d = p->list.first(); d != nullptr; d = d->next) {
                out << "PLI\t" << escapeField(d->data.id) << "\n";
                ++lines;
            }
        }
        const Song* lcur = loopList.getCurrent();
        out << "LOOP\t" << escapeField(lcur ? lcur->id : "") << "\n";
        if (loopList.first() != nullptr) {
            CNode* c = loopList.first();
            do {
                out << "LPI\t" << escapeField(c->data.id) << "\n";
                ++lines;
                c = c->next;
            } while (c != loopList.first());
        }
        for (QNode* q = playQueue.first(); q != nullptr; q = q->next) {
            out << "QUEUE\t" << escapeField(q->data.id) << "\n";
            ++lines;
        }
        // write history from the bottom so loading gives the same order
        int hc = historyStack.size();
        if (hc > 0) {
            const Song** arr = newArray<const Song*>(hc);
            int i = 0;
            for (StNode* s = historyStack.topNode(); s != nullptr; s = s->next) arr[i++] = &s->entry.song;
            for (int k = hc - 1; k >= 0; --k) {
                out << "HIST\t" << escapeField(arr[k]->id) << "\n";
                ++lines;
            }
            deleteArray(arr);
        }
        out.close();
        if (!out) {
            err = "Failed while writing '" + tmp + "'.";
            return false;
        }
        remove(path.c_str());
        if (rename(tmp.c_str(), path.c_str()) != 0) {
            err = "Could not move saved file into place.";
            return false;
        }
        linesOut = lines;
        return true;
    }

    bool loadFrom(const string& path, string& err, int& songsOut) {
        ifstream in(path.c_str(), ios::in | ios::binary);
        if (!in) {
            err = "No saved library at '" + path + "'.";
            return false;
        }
        string line;
        if (!getline(in, line) || trim(line) != "HYPERNODE_V1") {
            err = "Not a HyperNode library file.";
            return false;
        }
        resetAll();
        playlists.clearAll();
        string activeName;
        PlaylistNode* currentPl = nullptr;
        string plCurrentId;
        string loopCurrentId;
        const int MAXF = 9;
        string f[MAXF];
        songsOut = 0;

        while (getline(in, line)) {
            if (!line.empty() && line[line.size() - 1] == '\r') line.erase(line.size() - 1);
            if (line.empty()) continue;
            for (int i = 0; i < MAXF; ++i) f[i].clear();
            int n = splitFields(line, f, MAXF);
            const string& tag = f[0];
            string e;
            if (tag == "LIB" && n >= 7) {
                Song s;
                s.id = f[1]; s.title = f[2]; s.artist = f[3]; s.album = f[4];
                s.duration = f[5]; s.filePath = f[6];
                s.plays = n >= 8 ? toInt(f[7], 0) : 0;
                if (library.addTrack(s, e)) ++songsOut;
            } else if (tag == "PLAYLIST" && n >= 2) {
                currentPl = playlists.find(f[1]);
                if (currentPl == nullptr) currentPl = playlists.create(f[1], e);
                if (n >= 3 && f[2] == "1") activeName = f[1];
                plCurrentId = n >= 4 ? f[3] : "";
            } else if (tag == "PLI" && n >= 2 && currentPl != nullptr) {
                const Song* s = library.findById(f[1]);
                if (s != nullptr && currentPl->list.addTrack(*s, e) && f[1] == plCurrentId) {
                    Song ignored;
                    currentPl->list.selectTrack(f[1], ignored, e);
                }
            } else if (tag == "LOOP") {
                loopCurrentId = n >= 2 ? f[1] : "";
            } else if (tag == "LPI" && n >= 2) {
                const Song* s = library.findById(f[1]);
                if (s != nullptr && loopList.addTrack(*s, e) && f[1] == loopCurrentId) {
                    Song ignored;
                    loopList.selectTrack(f[1], ignored, e);
                }
            } else if (tag == "QUEUE" && n >= 2) {
                const Song* s = library.findById(f[1]);
                if (s != nullptr) playQueue.enqueue(*s);
            } else if (tag == "HIST" && n >= 2) {
                const Song* s = library.findById(f[1]);
                if (s != nullptr) historyStack.push("PLAY", *s);
            }
        }
        playlists.makeDefaultIfEmpty();
        if (!activeName.empty()) {
            string e;
            playlists.switchTo(activeName, e);
        }
        return true;
    }

    static string arg(const string parts[], int n, int i) {
        return (n > i) ? trim(parts[i]) : "";
    }

public:
    string runCommand(const string& rawLine) {
        string line = rawLine;
        if (!line.empty() && line[line.size() - 1] == '\r') line.erase(line.size() - 1);
        if (trim(line).empty()) {
            return buildResponse(true, "State synchronized.", "System", "GET_STATE", "O(1)");
        }

        const int MAX_PARTS = 10;
        string parts[MAX_PARTS];
        int n = splitPipe(line, parts, MAX_PARTS);
        string cmd = trim(parts[0]);
        string err;

        if (cmd == "GET_STATE" || cmd == "MEM_STATS") {
            return buildResponse(true, "State synchronized.", "All Structures", "Snapshot traversal", "O(N)");
        }

        // --- library commands (SLL + hash table) ---
        if (cmd == "ADD_LIB" || cmd == "ADD_LIB_Q") {
            Song s;
            s.id = arg(parts, n, 1);
            s.title = arg(parts, n, 2);
            s.artist = arg(parts, n, 3).empty() ? "Unknown Artist" : arg(parts, n, 3);
            s.album = arg(parts, n, 4).empty() ? "Single" : arg(parts, n, 4);
            s.duration = arg(parts, n, 5).empty() ? "0:00" : arg(parts, n, 5);
            s.filePath = arg(parts, n, 6);
            bool ok = library.addTrack(s, err);
            if (cmd == "ADD_LIB_Q") {
                return simpleReply(ok, ok ? "Added '" + s.title + "'." : err);
            }
            if (!ok) {
                return buildResponse(false, err, "Hash Table + SLL", "index.get(id) != NULL -> reject", "O(1) avg");
            }
            return buildResponse(true, "Added '" + s.title + "' to Master Library.",
                                 "Singly Linked List (SLL) + Hash Table", "tail->next = new SNode; tail = node; index.put(id)", "O(1) avg");
        }

        if (cmd == "UPD_LIB") {
            Song updated;
            if (!library.updateTrack(arg(parts, n, 1), arg(parts, n, 2), arg(parts, n, 3),
                                     arg(parts, n, 4), arg(parts, n, 5), updated, err)) {
                return buildResponse(false, err, "Hash Table + SLL", "index.get(id) == NULL", "O(1) avg");
            }
            playlists.syncAll(updated);
            loopList.updateSongInfo(updated);
            playQueue.updateSongInfo(updated);
            historyStack.updateSongInfo(updated);
            undoStack.updateSongInfo(updated);
            redoStack.updateSongInfo(updated);
            return buildResponse(true, "Updated '" + updated.title + "' across all structures.",
                                 "Hash Table + SLL", "node = index.get(id); node->data = ...; sync copies", "O(1) lookup + O(N) sync");
        }

        if (cmd == "DEL_LIB") {
            Song removed;
            if (!deleteFromLibrary(arg(parts, n, 1), removed, err)) {
                return buildResponse(false, err, "Singly Linked List (SLL)", "deleteTrack() failed", "O(N)");
            }
            redoStack.clear();
            return buildResponse(true, "Deleted '" + removed.title + "' (saved to Undo Stack).",
                                 "Singly Linked List (SLL)", "prev->next = curr->next; delete curr; index.remove(id)", "O(N)");
        }

        if (cmd == "SEARCH_LIB") {
            int matches = 0;
            string resultsJson = library.searchToJsonArray(arg(parts, n, 1), matches);
            return buildResponse(true, "Found " + numToStr(matches) + " matching track(s).",
                                 "Singly Linked List (SLL)", "Linear search traversal", "O(N)",
                                 "\"searchResults\":" + resultsJson);
        }

        if (cmd == "FIND_ID") {
            string id = arg(parts, n, 1);
            const Song* s = library.findById(id);
            const SongHashTable& h = library.hashIndex();
            ostringstream extra;
            extra << "\"hashLookup\":{\"id\":\"" << escapeJson(id) << "\",\"bucket\":" << h.bucketIndex(id)
                  << ",\"probes\":" << h.chainLength(id) << ",\"found\":" << (s ? songToJson(*s) : "null") << "}";
            return buildResponse(s != nullptr, s ? "Found '" + s->title + "' via hash index." : "ID not in hash index.",
                                 "Hash Table (chaining)", "bucket = djb2(id) % capacity; walk chain", "O(1) avg", extra.str());
        }

        if (cmd == "HASH_INFO") {
            return buildResponse(true, "Hash table snapshot.", "Hash Table (chaining)", "Traverse all buckets", "O(capacity + N)",
                                 "\"hashBuckets\":" + library.hashIndex().bucketsJson());
        }

        if (cmd == "SORT_LIB") {
            string field = toLower(arg(parts, n, 1));
            if (field != "title" && field != "artist" && field != "album" && field != "duration" &&
                field != "plays" && field != "id") {
                field = "title";
            }
            bool asc = toLower(arg(parts, n, 2)) != "desc";
            long cmps = library.sortBy(field, asc);
            ostringstream extra;
            extra << "\"sortStats\":{\"field\":\"" << field << "\",\"ascending\":" << (asc ? "true" : "false")
                  << ",\"comparisons\":" << cmps << ",\"n\":" << library.size() << "}";
            return buildResponse(true, "Sorted library by " + field + (asc ? " (A→Z)" : " (Z→A)") + " with " + numToStr(cmps) + " comparisons.",
                                 "Merge Sort on SLL", "split(slow/fast) -> sort halves -> merge by relinking", "O(N log N)", extra.str());
        }

        if (cmd == "GROUP_BY") {
            string field = toLower(arg(parts, n, 1)) == "album" ? "album" : "artist";
            GroupBST tree;
            for (SNode* s = library.first(); s != nullptr; s = s->next) {
                tree.insert(field == "album" ? s->data.album : s->data.artist, s->data);
            }
            ostringstream extra;
            extra << "\"groups\":{\"field\":\"" << field << "\",\"nodes\":" << tree.size()
                  << ",\"height\":" << tree.height() << ",\"comparisons\":" << tree.comparisonCount()
                  << ",\"items\":" << tree.groupsJson() << ",\"tree\":" << tree.treeJsonStr() << "}";
            return buildResponse(true, "Grouped by " + field + " into " + numToStr(tree.size()) + " BST nodes.",
                                 "Binary Search Tree", "insert each song, then in-order traversal", "O(N log N) avg, O(N²) worst",
                                 extra.str());
        }

        if (cmd == "TOP_PLAYED") {
            int k = toInt(arg(parts, n, 1), 10);
            if (k <= 0) k = 10;
            MaxHeap heap(library.size());
            for (SNode* s = library.first(); s != nullptr; s = s->next) {
                if (s->data.plays > 0) heap.append(s->data.plays, &s->data);
            }
            heap.heapify();
            string heapArray = heap.arrayJson();
            ostringstream top;
            top << "[";
            HeapItem item;
            for (int i = 0; i < k && heap.removeMax(item); ++i) {
                if (i > 0) top << ",";
                top << songToJson(*item.song);
            }
            top << "]";
            ostringstream extra;
            extra << "\"topPlayed\":" << top.str() << ",\"heap\":" << heapArray;
            return buildResponse(true, "Built max-heap of play counts.", "Binary Max-Heap",
                                 "bottom-up heapify, then extract-max k times", "O(N + k log N)", extra.str());
        }

        // --- playlist commands (DLL + list of lists) ---
        if (cmd == "ADD_PL") {
            string id = arg(parts, n, 1);
            const Song* found = library.findById(id);
            if (!found) {
                return buildResponse(false, "Song ID '" + id + "' not found in Master Library.",
                                     "Doubly Linked List (DLL)", "addTrack() failed", "O(1)");
            }
            if (!pl().addTrack(*found, err)) {
                return buildResponse(false, err, "Doubly Linked List (DLL)", "addTrack() rejected", "O(N)");
            }
            return buildResponse(true, "Added '" + found->title + "' to " + playlists.activeName() + ".",
                                 "Doubly Linked List (DLL)", "tail->next = node; node->prev = tail; tail = node", "O(1) append");
        }

        if (cmd == "REM_PL") {
            Song removed;
            if (!removeFromPlaylist(arg(parts, n, 1), removed, err)) {
                return buildResponse(false, err, "Doubly Linked List (DLL)", "removeTrack() failed", "O(N)");
            }
            redoStack.clear();
            return buildResponse(true, "Removed '" + removed.title + "' from " + playlists.activeName() + ".",
                                 "Doubly Linked List (DLL)", "prev->next = next; next->prev = prev; delete", "O(N)");
        }

        if (cmd == "SELECT_PL") {
            Song selected;
            if (!pl().selectTrack(arg(parts, n, 1), selected, err)) {
                return buildResponse(false, err, "Doubly Linked List (DLL)", "selectTrack() failed", "O(N)");
            }
            Song played = recordPlay(selected);
            return playResponse(played, "Now playing '" + played.title + "'.",
                                "Doubly Linked List (DLL)", "current = matched DNode; push history", "O(N)");
        }

        if (cmd == "NEXT_PL" || cmd == "PREV_PL") {
            bool next = cmd == "NEXT_PL";
            Song s;
            bool ok = next ? pl().nextTrack(s, err) : pl().prevTrack(s, err);
            if (!ok) {
                return buildResponse(false, err, "Doubly Linked List (DLL)",
                                     next ? "current->next == NULL" : "current->prev == NULL", "O(1)");
            }
            Song played = recordPlay(s);
            return playResponse(played, (next ? "Next: '" : "Previous: '") + played.title + "'.",
                                "Doubly Linked List (DLL)", next ? "current = current->next" : "current = current->prev", "O(1)");
        }

        if (cmd == "MOVE_PL") {
            string id = arg(parts, n, 1);
            int pos = toInt(arg(parts, n, 2), -1);
            if (pos < 0 || !pl().moveTrack(id, pos, err)) {
                return buildResponse(false, err.empty() ? "Invalid position." : err, "Doubly Linked List (DLL)", "moveTrack() failed", "O(N)");
            }
            return buildResponse(true, "Moved song to position " + numToStr(pos + 1) + ".",
                                 "Doubly Linked List (DLL)", "unlink(node); relink before target", "O(N)");
        }

        if (cmd == "SHUFFLE_PL") {
            pl().shuffle(rng);
            return buildResponse(true, "Shuffled " + playlists.activeName() + ".",
                                 "Fisher-Yates on DLL", "swap random node pointers, relink prev/next", "O(N)");
        }

        if (cmd == "PL_CREATE") {
            PlaylistNode* p = playlists.create(arg(parts, n, 1), err);
            if (p == nullptr) return buildResponse(false, err, "List of Lists", "create() rejected", "O(P)");
            playlists.switchTo(p->name, err);
            return buildResponse(true, "Created playlist '" + p->name + "'.",
                                 "List of Lists (SLL of DLLs)", "tail->next = new PlaylistNode", "O(P)");
        }

        if (cmd == "PL_SWITCH") {
            if (!playlists.switchTo(arg(parts, n, 1), err)) return buildResponse(false, err, "List of Lists", "find() failed", "O(P)");
            return buildResponse(true, "Opened '" + playlists.activeName() + "'.",
                                 "List of Lists (SLL of DLLs)", "active = matched PlaylistNode", "O(P)");
        }

        if (cmd == "PL_RENAME") {
            if (!playlists.rename(arg(parts, n, 1), arg(parts, n, 2), err)) {
                return buildResponse(false, err, "List of Lists", "rename() failed", "O(P)");
            }
            return buildResponse(true, "Renamed playlist to '" + arg(parts, n, 2) + "'.",
                                 "List of Lists (SLL of DLLs)", "node->name = newName", "O(P)");
        }

        if (cmd == "PL_DELETE") {
            string name = arg(parts, n, 1);
            if (!playlists.remove(name, err)) return buildResponse(false, err, "List of Lists", "remove() failed", "O(P)");
            return buildResponse(true, "Deleted playlist '" + name + "'.",
                                 "List of Lists (SLL of DLLs)", "prev->next = curr->next; delete DLL + node", "O(P + M)");
        }

        // --- repeat loop commands (CLL) ---
        if (cmd == "ADD_CLL") {
            string id = arg(parts, n, 1);
            const Song* found = library.findById(id);
            if (!found) {
                return buildResponse(false, "Song ID '" + id + "' not found in Master Library.",
                                     "Circular Linked List (CLL)", "addTrack() failed", "O(1)");
            }
            if (!loopList.addTrack(*found, err)) {
                return buildResponse(false, err, "Circular Linked List (CLL)", "addTrack() rejected", "O(N)");
            }
            return buildResponse(true, "Added '" + found->title + "' to Repeat Loop.",
                                 "Circular Linked List (CLL)", "tail->next = node; node->next = head", "O(1) append");
        }

        if (cmd == "REM_CLL") {
            Song removed;
            if (!removeFromLoop(arg(parts, n, 1), removed, err)) {
                return buildResponse(false, err, "Circular Linked List (CLL)", "removeTrack() failed", "O(N)");
            }
            redoStack.clear();
            return buildResponse(true, "Removed '" + removed.title + "' from Repeat Loop.",
                                 "Circular Linked List (CLL)", "prev->next = target->next (keep tail->next == head)", "O(N)");
        }

        if (cmd == "SELECT_CLL") {
            Song selected;
            if (!loopList.selectTrack(arg(parts, n, 1), selected, err)) {
                return buildResponse(false, err, "Circular Linked List (CLL)", "selectTrack() failed", "O(N)");
            }
            Song played = recordPlay(selected);
            return playResponse(played, "Looping from '" + played.title + "'.",
                                "Circular Linked List (CLL)", "current = matched CNode", "O(N)");
        }

        if (cmd == "NEXT_CLL") {
            Song nextSong;
            bool wrapped = false;
            if (!loopList.nextLoop(nextSong, wrapped, err)) {
                return buildResponse(false, err, "Circular Linked List (CLL)", "nextLoop() failed", "O(1)");
            }
            Song played = recordPlay(nextSong);
            return playResponse(played,
                                wrapped ? "Wrapped tail->next == head: '" + played.title + "'." : "Loop next: '" + played.title + "'.",
                                "Circular Linked List (CLL)", "current = current->next (cyclic)", "O(1)",
                                string("\"loopWrapped\":") + (wrapped ? "true" : "false"));
        }

        // --- up next queue commands ---
        if (cmd == "ENQUEUE") {
            string id = arg(parts, n, 1);
            const Song* found = library.findById(id);
            if (!found) {
                return buildResponse(false, "Song ID '" + id + "' not found in Master Library.",
                                     "Linked Queue (FIFO)", "enqueue() failed", "O(1)");
            }
            playQueue.enqueue(*found);
            return buildResponse(true, "Queued '" + found->title + "'.",
                                 "Linked Queue (FIFO)", "rear->next = new QNode; rear = node", "O(1)");
        }

        if (cmd == "DEQUEUE") {
            Song dequeued;
            if (!playQueue.dequeue(dequeued, err)) {
                return buildResponse(false, err, "Linked Queue (FIFO)", "dequeue() on empty queue", "O(1)");
            }
            Song played = recordPlay(dequeued);
            return playResponse(played, "Playing '" + played.title + "' from the queue.",
                                "Linked Queue (FIFO)", "front = front->next; delete old front", "O(1)");
        }

        if (cmd == "REM_QUEUE") {
            Song removed;
            if (!playQueue.removeAt(toInt(arg(parts, n, 1), -1), removed, err)) {
                return buildResponse(false, err, "Linked Queue (FIFO)", "removeAt() failed", "O(N)");
            }
            return buildResponse(true, "Removed '" + removed.title + "' from Up Next.",
                                 "Linked Queue (FIFO)", "walk to position, prev->next = curr->next", "O(N)");
        }

        if (cmd == "CLEAR_QUEUE") {
            playQueue.clear();
            return buildResponse(true, "Cleared Up Next.", "Linked Queue (FIFO)", "delete all QNodes", "O(N)");
        }

        // --- history, undo and redo (stacks) ---
        if (cmd == "PUSH_HIST") {
            string id = arg(parts, n, 1);
            const Song* found = library.findById(id);
            if (!found) {
                return buildResponse(false, "Song ID '" + id + "' not found in Master Library.",
                                     "Linked Stack (LIFO)", "push() failed", "O(1)");
            }
            Song played = recordPlay(*found);
            return playResponse(played, "Playing '" + played.title + "'.",
                                "Linked Stack (LIFO) + Hash Table", "plays++ via index; node->next = top; top = node", "O(1)");
        }

        if (cmd == "POP_HIST") {
            UndoAction act;
            if (!historyStack.pop(act, err, "Recently Played")) {
                return buildResponse(false, err, "Linked Stack (LIFO)", "pop() on empty stack", "O(1)");
            }
            const Song* latest = library.findById(act.song.id);
            return playResponse(latest ? *latest : act.song, "Replaying '" + act.song.title + "'.",
                                "Linked Stack (LIFO)", "top = top->next; delete old top", "O(1)");
        }

        if (cmd == "UNDO") {
            UndoAction act;
            if (!undoStack.pop(act, err, "Undo")) {
                return buildResponse(false, err, "Linked Stack (LIFO)", "Undo pop() on empty stack", "O(1)");
            }
            if (!restore(act, err)) {
                return buildResponse(false, "Undo failed: " + err, "Linked Stack (LIFO)", "restore failed", "O(N)");
            }
            redoStack.push(act);
            return buildResponse(true, "Undid " + act.actionType + " for '" + act.song.title + "'.",
                                 "Linked Stack (LIFO)", "pop Undo -> restore node -> push Redo", "O(N)");
        }

        if (cmd == "REDO") {
            UndoAction act;
            if (!redoStack.pop(act, err, "Redo")) {
                return buildResponse(false, err, "Linked Stack (LIFO)", "Redo pop() on empty stack", "O(1)");
            }
            Song removed;
            bool ok = false;
            if (act.actionType == "DELETE_LIB") ok = deleteFromLibrary(act.song.id, removed, err);
            else if (act.actionType == "REMOVE_PL") {
                string prevActive = playlists.activeName();
                string e2;
                if (playlists.find(act.context) != nullptr) playlists.switchTo(act.context, e2);
                ok = removeFromPlaylist(act.song.id, removed, err);
                playlists.switchTo(prevActive, e2);
            } else if (act.actionType == "REMOVE_CLL") ok = removeFromLoop(act.song.id, removed, err);
            if (!ok) {
                return buildResponse(false, "Redo failed: " + err, "Linked Stack (LIFO)", "re-apply failed", "O(N)");
            }
            return buildResponse(true, "Redid " + act.actionType + " for '" + act.song.title + "'.",
                                 "Linked Stack (LIFO)", "pop Redo -> re-apply -> push Undo", "O(N)");
        }

        // --- save, load and reset ---
        if (cmd == "SAVE") {
            string path = arg(parts, n, 1);
            int lines = 0;
            if (path.empty() || !saveTo(path, err, lines)) {
                return simpleReply(false, path.empty() ? "SAVE needs a file path." : err);
            }
            return simpleReply(true, "Saved " + numToStr(library.size()) + " songs to disk.");
        }

        if (cmd == "LOAD") {
            int songs = 0;
            if (!loadFrom(arg(parts, n, 1), err, songs)) {
                return buildResponse(false, err, "File I/O", "LOAD failed", "O(N)");
            }
            return buildResponse(true, "Loaded " + numToStr(songs) + " songs from disk.",
                                 "File I/O -> all structures", "parse lines, rebuild SLL/DLLs/CLL/Queue/Stack", "O(N)");
        }

        if (cmd == "RESET_ALL") {
            resetAll();
            return buildResponse(true, "All structures cleared.", "All Structures", "delete every node", "O(N)");
        }

        return buildResponse(false, "Unknown command: " + cmd, "Engine", "Invalid command", "O(1)");
    }
};

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    MusicEngine engine;
    string line;

    while (getline(cin, line)) {
        string trimmed = trim(line);
        if (trimmed == "EXIT") {
            cout << "{\"ok\":true,\"message\":\"Engine shutting down cleanly.\"}\n" << flush;
            break;
        }
        cout << engine.runCommand(line) << "\n" << flush;
    }
    return 0;
}

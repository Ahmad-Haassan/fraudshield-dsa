#include <algorithm>
#include <iomanip>
#include <iostream>
#include <queue>
#include <sstream>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <vector>

// FraudShield Core C++17 DSA Engine
// Implements ALL core Data Structures & Algorithms:
//   1. Doubly Linked List (Database) - Primary in-memory record store (prev <-> node <-> next) + Merge Sort
//   2. Singly Linked List            - Chronological transaction stream (head -> next -> NULL)
//   3. Linked LIFO Stack             - Reversal / undo workflow ordering
//   4. Linked FIFO Queue             - Pending investigation cases ordering
//   5. Binary Max-Heap (Priority Q)  - Risk-score prioritization of fraud transactions
//   6. Binary Search Tree (BST)      - O(log n) account lookup + search path tracking
//   7. Hash Table (Chained)          - O(1) average lookup with linked-list collision chains
//   8. Directed Graph (Adj List)     - Account money-flow network, BFS reachability & cycle detection

static std::string jsonEscape(const std::string& s) {
    std::string out;
    out.reserve(s.size() + 4);
    for (char c : s) {
        switch (c) {
            case '"': out += "\\\""; break;
            case '\\': out += "\\\\"; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default: out += c; break;
        }
    }
    return out;
}

static std::vector<std::string> splitLine(const std::string& line, char delim) {
    std::vector<std::string> parts;
    std::stringstream ss(line);
    std::string item;
    while (std::getline(ss, item, delim)) {
        parts.push_back(item);
    }
    return parts;
}

static std::string makeNodeAddr(int seq) {
    std::stringstream ss;
    ss << "0x" << std::uppercase << std::hex << (0x1000 + seq * 0x10);
    return ss.str();
}

// ---------------------------------------------------------------------------
// 1. Doubly Linked List Database (Primary Record Store + Merge Sort)
// ---------------------------------------------------------------------------
struct DbNode {
    std::string nodeId;
    std::string table; // ACC, TXN, CASE, REV
    std::string key;
    std::string label;
    long long value;
    std::string meta;
    DbNode* prev;
    DbNode* next;

    DbNode(std::string nid, std::string tbl, std::string k, std::string lbl, long long val, std::string m)
        : nodeId(std::move(nid)),
          table(std::move(tbl)),
          key(std::move(k)),
          label(std::move(lbl)),
          value(val),
          meta(std::move(m)),
          prev(nullptr),
          next(nullptr) {}
};

class DatabaseLinkedList {
    DbNode* head = nullptr;
    DbNode* tail = nullptr;
    int count = 0;
    int nextSeq = 1;

    DbNode* splitHalf(DbNode* source) {
        DbNode* slow = source;
        DbNode* fast = source->next;
        while (fast && fast->next) {
            slow = slow->next;
            fast = fast->next->next;
        }
        DbNode* mid = slow->next;
        slow->next = nullptr;
        if (mid) mid->prev = nullptr;
        return mid;
    }

    DbNode* mergeSortedByValue(DbNode* a, DbNode* b) {
        if (!a) return b;
        if (!b) return a;
        if (a->value >= b->value) {
            a->next = mergeSortedByValue(a->next, b);
            if (a->next) a->next->prev = a;
            a->prev = nullptr;
            return a;
        } else {
            b->next = mergeSortedByValue(a, b->next);
            if (b->next) b->next->prev = b;
            b->prev = nullptr;
            return b;
        }
    }

    DbNode* mergeSortRec(DbNode* node) {
        if (!node || !node->next) return node;
        DbNode* second = splitHalf(node);
        node = mergeSortRec(node);
        second = mergeSortRec(second);
        return mergeSortedByValue(node, second);
    }

public:
    ~DatabaseLinkedList() {
        while (head) {
            DbNode* tmp = head;
            head = head->next;
            delete tmp;
        }
    }

    void append(const std::string& table, const std::string& key, const std::string& label, long long value, const std::string& meta) {
        auto* n = new DbNode(makeNodeAddr(nextSeq++), table, key, label, value, meta);
        if (!tail) {
            head = tail = n;
        } else {
            tail->next = n;
            n->prev = tail;
            tail = n;
        }
        count++;
    }

    void sortByValueDesc() {
        if (!head || !head->next) return;
        head = mergeSortRec(head);
        DbNode* cur = head;
        while (cur && cur->next) cur = cur->next;
        tail = cur;
    }

    std::vector<DbNode*> toVector(int limit = 40) const {
        std::vector<DbNode*> out;
        DbNode* cur = head;
        while (cur && static_cast<int>(out.size()) < limit) {
            out.push_back(cur);
            cur = cur->next;
        }
        return out;
    }

    int size() const { return count; }
    std::string headId() const { return head ? head->nodeId : "NULL"; }
    std::string tailId() const { return tail ? tail->nodeId : "NULL"; }
};

// ---------------------------------------------------------------------------
// 2. Binary Search Tree (BST) with Node Export & Search Path Tracking
// ---------------------------------------------------------------------------
struct BSTNode {
    std::string key;
    std::string label;
    long long value;
    BSTNode* left;
    BSTNode* right;
    BSTNode(std::string k, std::string l, long long v)
        : key(std::move(k)), label(std::move(l)), value(v), left(nullptr), right(nullptr) {}
};

struct BSTExportNode {
    std::string key;
    std::string label;
    long long value;
    std::string leftKey;
    std::string rightKey;
    int depth;
};

class BST {
    BSTNode* root = nullptr;
    int count = 0;

    void insertNode(BSTNode*& node, const std::string& k, const std::string& l, long long v) {
        if (!node) {
            node = new BSTNode(k, l, v);
            count++;
            return;
        }
        if (k < node->key) insertNode(node->left, k, l, v);
        else if (k > node->key) insertNode(node->right, k, l, v);
        else {
            node->label = l;
            node->value = v;
        }
    }

    int heightOf(BSTNode* node) const {
        if (!node) return 0;
        return 1 + std::max(heightOf(node->left), heightOf(node->right));
    }

    void freeNode(BSTNode* node) {
        if (!node) return;
        freeNode(node->left);
        freeNode(node->right);
        delete node;
    }

public:
    ~BST() { freeNode(root); }

    void insert(const std::string& k, const std::string& l, long long v) {
        insertNode(root, k, l, v);
    }

    struct SearchResult {
        bool found = false;
        std::string key;
        std::string label;
        long long value = 0;
        int comparisons = 0;
        std::vector<std::string> visitedPath;
    };

    SearchResult search(const std::string& target) const {
        SearchResult res;
        BSTNode* cur = root;
        while (cur) {
            res.comparisons++;
            res.visitedPath.push_back(cur->key);
            if (target == cur->key) {
                res.found = true;
                res.key = cur->key;
                res.label = cur->label;
                res.value = cur->value;
                return res;
            }
            cur = (target < cur->key) ? cur->left : cur->right;
        }
        return res;
    }

    std::vector<BSTExportNode> exportLevelOrder() const {
        std::vector<BSTExportNode> out;
        if (!root) return out;
        std::queue<std::pair<BSTNode*, int>> q;
        q.push({root, 0});
        while (!q.empty()) {
            auto [node, depth] = q.front();
            q.pop();
            BSTExportNode ex;
            ex.key = node->key;
            ex.label = node->label;
            ex.value = node->value;
            ex.leftKey = node->left ? node->left->key : "";
            ex.rightKey = node->right ? node->right->key : "";
            ex.depth = depth;
            out.push_back(std::move(ex));
            if (node->left) q.push({node->left, depth + 1});
            if (node->right) q.push({node->right, depth + 1});
        }
        return out;
    }

    int size() const { return count; }
    int height() const { return heightOf(root); }
    std::string rootKey() const { return root ? root->key : ""; }
};

// ---------------------------------------------------------------------------
// 3. Linked FIFO Queue for pending investigation cases
// ---------------------------------------------------------------------------
struct QueueNode {
    std::string nodeId;
    std::string id;
    std::string info;
    QueueNode* next;
    QueueNode(std::string nid, std::string i, std::string inf)
        : nodeId(std::move(nid)), id(std::move(i)), info(std::move(inf)), next(nullptr) {}
};

class CaseQueue {
    QueueNode* head = nullptr;
    QueueNode* tail = nullptr;
    int count = 0;
    int seq = 1;

public:
    ~CaseQueue() {
        while (head) {
            QueueNode* tmp = head;
            head = head->next;
            delete tmp;
        }
    }

    void enqueue(const std::string& id, const std::string& info) {
        std::stringstream ss;
        ss << "Q" << seq++;
        auto* n = new QueueNode(ss.str(), id, info);
        if (!tail) {
            head = tail = n;
        } else {
            tail->next = n;
            tail = n;
        }
        count++;
    }

    std::vector<QueueNode*> toVector() const {
        std::vector<QueueNode*> out;
        QueueNode* cur = head;
        while (cur) {
            out.push_back(cur);
            cur = cur->next;
        }
        return out;
    }

    int size() const { return count; }
};

// ---------------------------------------------------------------------------
// 4. Linked LIFO Stack for reversal / undo workflow
// ---------------------------------------------------------------------------
struct StackNode {
    std::string nodeId;
    std::string id;
    std::string info;
    StackNode* next;
    StackNode(std::string nid, std::string i, std::string inf, StackNode* n)
        : nodeId(std::move(nid)), id(std::move(i)), info(std::move(inf)), next(n) {}
};

class ReversalStack {
    StackNode* topNode = nullptr;
    int count = 0;
    int seq = 1;

public:
    ~ReversalStack() {
        while (topNode) {
            StackNode* tmp = topNode;
            topNode = topNode->next;
            delete tmp;
        }
    }

    void push(const std::string& id, const std::string& info) {
        std::stringstream ss;
        ss << "S" << seq++;
        topNode = new StackNode(ss.str(), id, info, topNode);
        count++;
    }

    std::vector<StackNode*> toVector() const {
        std::vector<StackNode*> out;
        StackNode* cur = topNode;
        while (cur) {
            out.push_back(cur);
            cur = cur->next;
        }
        return out;
    }

    int size() const { return count; }
};

// ---------------------------------------------------------------------------
// 5. Binary Max-Heap (Priority Queue) for High-Risk Fraud Transactions
// ---------------------------------------------------------------------------
struct HeapItem {
    std::string id;
    std::string label;
    int riskScore;
    long long amount;
    std::string status;
};

class RiskMaxHeap {
    std::vector<HeapItem> heap;

    void heapifyUp(int idx) {
        while (idx > 0) {
            int parent = (idx - 1) / 2;
            if (heap[idx].riskScore > heap[parent].riskScore ||
                (heap[idx].riskScore == heap[parent].riskScore && heap[idx].amount > heap[parent].amount)) {
                std::swap(heap[idx], heap[parent]);
                idx = parent;
            } else {
                break;
            }
        }
    }

public:
    void push(const std::string& id, const std::string& label, int riskScore, long long amount, const std::string& status) {
        heap.push_back({id, label, riskScore, amount, status});
        heapifyUp(static_cast<int>(heap.size()) - 1);
    }

    const std::vector<HeapItem>& nodes() const { return heap; }
    int size() const { return static_cast<int>(heap.size()); }
};

// ---------------------------------------------------------------------------
// 6. Hash Table (Separate Chaining with Linked Lists)
// ---------------------------------------------------------------------------
struct HashNode {
    std::string key;
    std::string table;
    std::string label;
    long long value;
    HashNode* next;
    HashNode(std::string k, std::string t, std::string l, long long v, HashNode* n)
        : key(std::move(k)), table(std::move(t)), label(std::move(l)), value(v), next(n) {}
};

class ChainedHashTable {
    static constexpr int BUCKETS = 11;
    HashNode* buckets[BUCKETS] = {nullptr};
    int totalItems = 0;
    int collisions = 0;

    int hashKey(const std::string& key) const {
        unsigned long long h = 0;
        for (unsigned char c : key) {
            h = (h * 31ULL + c) % BUCKETS;
        }
        return static_cast<int>(h);
    }

public:
    ~ChainedHashTable() {
        for (int i = 0; i < BUCKETS; ++i) {
            HashNode* cur = buckets[i];
            while (cur) {
                HashNode* tmp = cur;
                cur = cur->next;
                delete tmp;
            }
        }
    }

    void insert(const std::string& key, const std::string& table, const std::string& label, long long value) {
        int idx = hashKey(key);
        if (buckets[idx] != nullptr) collisions++;
        buckets[idx] = new HashNode(key, table, label, value, buckets[idx]);
        totalItems++;
    }

    int bucketCount() const { return BUCKETS; }
    int size() const { return totalItems; }
    int collisionCount() const { return collisions; }
    HashNode* bucketHead(int idx) const { return buckets[idx]; }
};

// ---------------------------------------------------------------------------
// 7. Directed Graph (Adjacency List) for suspicious account relationships
// ---------------------------------------------------------------------------
struct Edge {
    std::string to;
    long long amount;
    std::string txnId;
};

class AccountGraph {
    std::unordered_map<std::string, std::vector<Edge>> adj;
    std::unordered_set<std::string> nodes;
    std::unordered_map<std::string, int> inDeg;
    std::unordered_map<std::string, int> outDeg;
    std::unordered_map<std::string, long long> sentSum;
    std::unordered_map<std::string, long long> recvSum;

public:
    void addEdge(const std::string& from, const std::string& to, long long amount, const std::string& txnId) {
        nodes.insert(from);
        nodes.insert(to);
        adj[from].push_back({to, amount, txnId});
        outDeg[from]++;
        inDeg[to]++;
        sentSum[from] += amount;
        recvSum[to] += amount;
    }

    int nodeCount() const { return static_cast<int>(nodes.size()); }

    int edgeCount() const {
        int total = 0;
        for (const auto& kv : adj) total += static_cast<int>(kv.second.size());
        return total;
    }

    std::vector<std::string> sortedNodes() const {
        std::vector<std::string> out(nodes.begin(), nodes.end());
        std::sort(out.begin(), out.end());
        return out;
    }

    int getInDegree(const std::string& id) const {
        auto it = inDeg.find(id);
        return it == inDeg.end() ? 0 : it->second;
    }

    int getOutDegree(const std::string& id) const {
        auto it = outDeg.find(id);
        return it == outDeg.end() ? 0 : it->second;
    }

    long long getSent(const std::string& id) const {
        auto it = sentSum.find(id);
        return it == sentSum.end() ? 0 : it->second;
    }

    long long getRecv(const std::string& id) const {
        auto it = recvSum.find(id);
        return it == recvSum.end() ? 0 : it->second;
    }

    const std::unordered_map<std::string, std::vector<Edge>>& adjacency() const { return adj; }

    std::vector<std::pair<std::string, std::string>> findReciprocalLinks() const {
        std::vector<std::pair<std::string, std::string>> pairs;
        std::unordered_set<std::string> seen;
        for (const auto& kv : adj) {
            const std::string& a = kv.first;
            for (const auto& e : kv.second) {
                const std::string& b = e.to;
                if (a == b) continue;
                auto it = adj.find(b);
                if (it == adj.end()) continue;
                bool hasBack = false;
                for (const auto& be : it->second) {
                    if (be.to == a) {
                        hasBack = true;
                        break;
                    }
                }
                if (hasBack) {
                    std::string lo = (a < b) ? a : b;
                    std::string hi = (a < b) ? b : a;
                    std::string sig = lo + "|" + hi;
                    if (seen.insert(sig).second) {
                        pairs.emplace_back(lo, hi);
                    }
                }
            }
        }
        return pairs;
    }

    std::vector<std::string> bfsFrom(const std::string& start) const {
        std::vector<std::string> order;
        if (nodes.find(start) == nodes.end()) return order;
        std::unordered_set<std::string> visited;
        std::queue<std::string> q;
        visited.insert(start);
        q.push(start);
        while (!q.empty()) {
            std::string cur = q.front();
            q.pop();
            order.push_back(cur);
            auto it = adj.find(cur);
            if (it == adj.end()) continue;
            for (const auto& e : it->second) {
                if (visited.insert(e.to).second) q.push(e.to);
            }
        }
        return order;
    }
};

// ---------------------------------------------------------------------------
// 8. Singly Linked List for chronological transaction records
// ---------------------------------------------------------------------------
struct TxnNode {
    std::string nodeId;
    std::string id;
    std::string sender;
    std::string receiver;
    long long amount;
    std::string status;
    TxnNode* next;
    TxnNode(std::string nid, std::string i, std::string s, std::string r, long long a, std::string st)
        : nodeId(std::move(nid)), id(std::move(i)), sender(std::move(s)), receiver(std::move(r)), amount(a), status(std::move(st)), next(nullptr) {}
};

class TransactionLinkedList {
    TxnNode* head = nullptr;
    TxnNode* tail = nullptr;
    int count = 0;
    int seq = 1;

public:
    ~TransactionLinkedList() {
        while (head) {
            TxnNode* tmp = head;
            head = head->next;
            delete tmp;
        }
    }

    void append(const std::string& id, const std::string& s, const std::string& r, long long a, const std::string& st) {
        std::stringstream ss;
        ss << "TX" << seq++;
        auto* node = new TxnNode(ss.str(), id, s, r, a, st);
        if (!tail) {
            head = tail = node;
        } else {
            tail->next = node;
            tail = node;
        }
        count++;
    }

    std::vector<TxnNode*> recent(int limit) const {
        std::vector<TxnNode*> all;
        TxnNode* cur = head;
        while (cur && static_cast<int>(all.size()) < limit) {
            all.push_back(cur);
            cur = cur->next;
        }
        return all;
    }

    int size() const { return count; }
};

int main(int argc, char* argv[]) {
    std::string command = (argc > 1) ? argv[1] : "summary";
    std::string query = (argc > 2) ? argv[2] : "";

    DatabaseLinkedList dbList;
    BST bst;
    CaseQueue caseQueue;
    ReversalStack reversalStack;
    RiskMaxHeap riskHeap;
    ChainedHashTable hashTable;
    AccountGraph graph;
    TransactionLinkedList txnList;

    // Input protocol (tab-delimited lines from stdin, safe against injection):
    //   ACC\tkey\tlabel\tbalance
    //   TXN\tid\tsender\treceiver\tamount\tstatus[\triskScore]
    //   CASE\tid\tinfo
    //   REV\tid\tinfo
    std::string line;
    while (std::getline(std::cin, line)) {
        if (line.empty()) continue;
        auto parts = splitLine(line, '\t');
        if (parts.empty()) continue;
        const std::string& kind = parts[0];
        if (kind == "ACC" && parts.size() >= 4) {
            long long val = 0;
            try { val = std::stoll(parts[3]); } catch (...) { val = 0; }
            bst.insert(parts[1], parts[2], val);
            dbList.append("ACC", parts[1], parts[2], val, "Account");
            hashTable.insert(parts[1], "ACC", parts[2], val);
        } else if (kind == "TXN" && parts.size() >= 6) {
            long long amt = 0;
            int riskScore = 0;
            try { amt = std::stoll(parts[4]); } catch (...) { amt = 0; }
            if (parts.size() >= 7) {
                try { riskScore = std::stoi(parts[6]); } catch (...) { riskScore = 0; }
            }
            txnList.append(parts[1], parts[2], parts[3], amt, parts[5]);
            graph.addEdge(parts[2], parts[3], amt, parts[1]);
            dbList.append("TXN", parts[1], parts[2] + " -> " + parts[3], amt, parts[5]);
            hashTable.insert(parts[1], "TXN", parts[2] + " -> " + parts[3], amt);
            riskHeap.push(parts[1], parts[2] + " -> " + parts[3], riskScore, amt, parts[5]);
        } else if (kind == "CASE" && parts.size() >= 3) {
            caseQueue.enqueue(parts[1], parts[2]);
            dbList.append("CASE", parts[1], parts[2], 0, "Case");
        } else if (kind == "REV" && parts.size() >= 3) {
            reversalStack.push(parts[1], parts[2]);
            dbList.append("REV", parts[1], parts[2], 0, "Reversal");
        }
    }

    if (command == "search") {
        auto res = bst.search(query);
        auto related = graph.bfsFrom(query);
        std::cout << "{";
        std::cout << "\"executionMode\":\"CPP17_NATIVE\",";
        std::cout << "\"engine\":\"C++17 BST + Graph BFS\",";
        std::cout << "\"query\":\"" << jsonEscape(query) << "\",";
        std::cout << "\"found\":" << (res.found ? "true" : "false") << ",";
        std::cout << "\"comparisons\":" << res.comparisons << ",";
        std::cout << "\"bstSize\":" << bst.size() << ",";
        std::cout << "\"bstHeight\":" << bst.height() << ",";
        std::cout << "\"key\":\"" << jsonEscape(res.key) << "\",";
        std::cout << "\"label\":\"" << jsonEscape(res.label) << "\",";
        std::cout << "\"value\":" << res.value << ",";
        std::cout << "\"visitedPath\":[";
        for (size_t i = 0; i < res.visitedPath.size(); ++i) {
            if (i > 0) std::cout << ",";
            std::cout << "\"" << jsonEscape(res.visitedPath[i]) << "\"";
        }
        std::cout << "],";
        std::cout << "\"reachableAccounts\":[";
        for (size_t i = 0; i < related.size(); ++i) {
            if (i > 0) std::cout << ",";
            std::cout << "\"" << jsonEscape(related[i]) << "\"";
        }
        std::cout << "]}\n";
        return 0;
    }

    if (query == "sort-db") {
        dbList.sortByValueDesc();
    }

    // Default: summary with full Node representations for visual rendering
    auto cases = caseQueue.toVector();
    auto revs = reversalStack.toVector();
    auto cycles = graph.findReciprocalLinks();
    auto recentTxns = txnList.recent(12);
    auto bstNodes = bst.exportLevelOrder();
    const auto& heapNodes = riskHeap.nodes();
    auto dbNodes = dbList.toVector(40);
    auto graphNodes = graph.sortedNodes();

    std::cout << "{";
    std::cout << "\"executionMode\":\"CPP17_NATIVE\",";
    std::cout << "\"engine\":\"C++17 FraudShield All-DSA Engine\",";

    // 1. Doubly Linked List Database
    std::cout << "\"databaseLinkedList\":{\"size\":" << dbList.size()
              << ",\"headId\":\"" << jsonEscape(dbList.headId())
              << "\",\"tailId\":\"" << jsonEscape(dbList.tailId())
              << "\",\"sorted\":" << (query == "sort-db" ? "true" : "false")
              << ",\"nodes\":[";
    for (size_t i = 0; i < dbNodes.size(); ++i) {
        if (i > 0) std::cout << ",";
        DbNode* n = dbNodes[i];
        std::cout << "{\"nodeId\":\"" << jsonEscape(n->nodeId)
                  << "\",\"prevNodeId\":\"" << (n->prev ? jsonEscape(n->prev->nodeId) : "NULL")
                  << "\",\"nextNodeId\":\"" << (n->next ? jsonEscape(n->next->nodeId) : "NULL")
                  << "\",\"table\":\"" << jsonEscape(n->table)
                  << "\",\"key\":\"" << jsonEscape(n->key)
                  << "\",\"label\":\"" << jsonEscape(n->label)
                  << "\",\"value\":" << n->value
                  << ",\"meta\":\"" << jsonEscape(n->meta) << "\"}";
    }
    std::cout << "]},";

    // 2. BST
    std::cout << "\"bst\":{\"nodes\":" << bst.size()
              << ",\"height\":" << bst.height()
              << ",\"rootKey\":\"" << jsonEscape(bst.rootKey())
              << "\",\"treeNodes\":[";
    for (size_t i = 0; i < bstNodes.size(); ++i) {
        if (i > 0) std::cout << ",";
        const auto& bn = bstNodes[i];
        std::cout << "{\"key\":\"" << jsonEscape(bn.key)
                  << "\",\"label\":\"" << jsonEscape(bn.label)
                  << "\",\"value\":" << bn.value
                  << ",\"leftKey\":\"" << jsonEscape(bn.leftKey)
                  << "\",\"rightKey\":\"" << jsonEscape(bn.rightKey)
                  << "\",\"depth\":" << bn.depth << "}";
    }
    std::cout << "]},";

    // 3. Queue
    std::cout << "\"queue\":{\"size\":" << caseQueue.size() << ",\"items\":[";
    for (size_t i = 0; i < cases.size(); ++i) {
        if (i > 0) std::cout << ",";
        QueueNode* qn = cases[i];
        std::cout << "{\"nodeId\":\"" << jsonEscape(qn->nodeId)
                  << "\",\"nextNodeId\":\"" << (qn->next ? jsonEscape(qn->next->nodeId) : "NULL")
                  << "\",\"id\":\"" << jsonEscape(qn->id)
                  << "\",\"info\":\"" << jsonEscape(qn->info) << "\"}";
    }
    std::cout << "]},";

    // 4. Stack
    std::cout << "\"stack\":{\"size\":" << reversalStack.size() << ",\"items\":[";
    for (size_t i = 0; i < revs.size(); ++i) {
        if (i > 0) std::cout << ",";
        StackNode* sn = revs[i];
        std::cout << "{\"nodeId\":\"" << jsonEscape(sn->nodeId)
                  << "\",\"nextNodeId\":\"" << (sn->next ? jsonEscape(sn->next->nodeId) : "NULL")
                  << "\",\"id\":\"" << jsonEscape(sn->id)
                  << "\",\"info\":\"" << jsonEscape(sn->info) << "\"}";
    }
    std::cout << "]},";

    // 5. Max-Heap
    int heapLimit = std::min(static_cast<int>(heapNodes.size()), 15);
    std::cout << "\"maxHeap\":{\"size\":" << riskHeap.size() << ",\"nodes\":[";
    for (int i = 0; i < heapLimit; ++i) {
        if (i > 0) std::cout << ",";
        const auto& hn = heapNodes[i];
        int parentIdx = (i == 0) ? -1 : (i - 1) / 2;
        int leftIdx = (2 * i + 1 < heapLimit) ? (2 * i + 1) : -1;
        int rightIdx = (2 * i + 2 < heapLimit) ? (2 * i + 2) : -1;
        std::cout << "{\"index\":" << i
                  << ",\"parentIndex\":" << parentIdx
                  << ",\"leftIndex\":" << leftIdx
                  << ",\"rightIndex\":" << rightIdx
                  << ",\"id\":\"" << jsonEscape(hn.id)
                  << "\",\"label\":\"" << jsonEscape(hn.label)
                  << "\",\"riskScore\":" << hn.riskScore
                  << ",\"amount\":" << hn.amount
                  << ",\"status\":\"" << jsonEscape(hn.status) << "\"}";
    }
    std::cout << "]},";

    // 6. Hash Table
    double lf = hashTable.bucketCount() > 0
        ? static_cast<double>(hashTable.size()) / static_cast<double>(hashTable.bucketCount())
        : 0.0;
    std::cout << "\"hashTable\":{\"bucketCount\":" << hashTable.bucketCount()
              << ",\"size\":" << hashTable.size()
              << ",\"collisions\":" << hashTable.collisionCount()
              << ",\"loadFactor\":" << std::fixed << std::setprecision(2) << lf
              << ",\"buckets\":[";
    for (int b = 0; b < hashTable.bucketCount(); ++b) {
        if (b > 0) std::cout << ",";
        std::cout << "{\"index\":" << b << ",\"chain\":[";
        HashNode* cur = hashTable.bucketHead(b);
        bool first = true;
        while (cur) {
            if (!first) std::cout << ",";
            first = false;
            std::cout << "{\"key\":\"" << jsonEscape(cur->key)
                      << "\",\"table\":\"" << jsonEscape(cur->table)
                      << "\",\"label\":\"" << jsonEscape(cur->label)
                      << "\",\"value\":" << cur->value << "}";
            cur = cur->next;
        }
        std::cout << "]}";
    }
    std::cout << "]},";

    // 7. Directed Graph
    std::cout << "\"graph\":{\"nodes\":" << graph.nodeCount()
              << ",\"edges\":" << graph.edgeCount()
              << ",\"nodeList\":[";
    for (size_t i = 0; i < graphNodes.size(); ++i) {
        if (i > 0) std::cout << ",";
        const std::string& id = graphNodes[i];
        std::cout << "{\"id\":\"" << jsonEscape(id)
                  << "\",\"inDegree\":" << graph.getInDegree(id)
                  << ",\"outDegree\":" << graph.getOutDegree(id)
                  << ",\"totalSent\":" << graph.getSent(id)
                  << ",\"totalReceived\":" << graph.getRecv(id) << "}";
    }
    std::cout << "],\"edgeList\":[";
    bool firstEdge = true;
    for (const auto& kv : graph.adjacency()) {
        for (const auto& e : kv.second) {
            if (!firstEdge) std::cout << ",";
            firstEdge = false;
            std::cout << "{\"from\":\"" << jsonEscape(kv.first)
                      << "\",\"to\":\"" << jsonEscape(e.to)
                      << "\",\"amount\":" << e.amount
                      << ",\"txnId\":\"" << jsonEscape(e.txnId) << "\"}";
        }
    }
    std::cout << "],\"reciprocalPairs\":[";
    for (size_t i = 0; i < cycles.size(); ++i) {
        if (i > 0) std::cout << ",";
        std::cout << "{\"from\":\"" << jsonEscape(cycles[i].first)
                  << "\",\"to\":\"" << jsonEscape(cycles[i].second) << "\"}";
    }
    std::cout << "]},";

    // 8. Singly Linked List (Transactions)
    std::cout << "\"linkedList\":{\"size\":" << txnList.size() << ",\"headItems\":[";
    for (size_t i = 0; i < recentTxns.size(); ++i) {
        if (i > 0) std::cout << ",";
        TxnNode* tx = recentTxns[i];
        std::cout << "{\"nodeId\":\"" << jsonEscape(tx->nodeId)
                  << "\",\"nextNodeId\":\"" << (tx->next ? jsonEscape(tx->next->nodeId) : "NULL")
                  << "\",\"id\":\"" << jsonEscape(tx->id)
                  << "\",\"sender\":\"" << jsonEscape(tx->sender)
                  << "\",\"receiver\":\"" << jsonEscape(tx->receiver)
                  << "\",\"amount\":" << tx->amount
                  << ",\"status\":\"" << jsonEscape(tx->status) << "\"}";
    }
    std::cout << "]}}\n";
    return 0;
}

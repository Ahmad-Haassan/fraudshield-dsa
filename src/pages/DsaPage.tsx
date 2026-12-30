import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { StatCard } from '../components/StatCard';
import { useToast } from '../components/Toast';
import {
  BstNodeVisualizer,
  GraphNodeVisualizer,
  HashTableNodeVisualizer,
  LinearNodeChainVisualizer,
  LinkedListDbVisualizer,
  MaxHeapNodeVisualizer,
} from '../components/DsaNodeVisualizer';
import { api } from '../services/api';
import { formatPKR } from '../utils/format';
import type { DsaSearchResult, DsaSummary } from '../types';

type DsaTab = 'db-linked-list' | 'bst-graph' | 'max-heap' | 'hash-table' | 'linear';

export const DsaPage: React.FC = () => {
  const { mode } = useAuth();
  const { showToast } = useToast();

  const [summary, setSummary] = useState<DsaSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [sortDb, setSortDb] = useState(false);
  const [activeTab, setActiveTab] = useState<DsaTab>('db-linked-list');
  const [searchKey, setSearchKey] = useState('');
  const [searchResult, setSearchResult] = useState<DsaSearchResult | null>(null);

  const loadSummary = useCallback(
    async (sorted = sortDb) => {
      setLoading(true);
      try {
        const res = await api.getDsaSummary(sorted);
        setSummary(res);
      } catch (err) {
        showToast((err as Error).message, 'error');
      } finally {
        setLoading(false);
      }
    },
    [showToast, sortDb]
  );

  useEffect(() => {
    void loadSummary(sortDb);
  }, [loadSummary, mode, sortDb]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchKey.trim();
    if (!q) return;
    try {
      const res = await api.searchDsa(q);
      setSearchResult(res);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleBstNodeClick = async (key: string) => {
    setSearchKey(key);
    try {
      const res = await api.searchDsa(key);
      setSearchResult(res);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold text-[#1F241D]">C++17 DSA Engine &amp; Node Visualizer</h1>
            {summary && (
              <span
                className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded border ${
                  summary.executionMode === 'CPP17_NATIVE'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {summary.executionMode === 'CPP17_NATIVE' ? 'C++17 Native Binary' : 'TS Mirror (Compile C++17 for Native)'}
              </span>
            )}
          </div>
          <p className="text-xs text-[#5F6659] mt-0.5">
            Linked List Database, BST, Max-Heap, Hash Table, Stack, Queue &amp; Directed Graph visualized as Nodes for {mode} Mode.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadSummary(sortDb)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-white border border-[#D3D6CD] text-xs font-semibold rounded-md cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
          <StatCard label="Linked List DB" value={summary.databaseLinkedList.size} helper="Doubly linked" accent="olive" />
          <StatCard label="BST Nodes" value={summary.bst.nodes} helper={`Height ${summary.bst.height}`} />
          <StatCard label="Max-Heap" value={summary.maxHeap.size} helper="Risk priority" />
          <StatCard label="Hash Table" value={summary.hashTable.size} helper={`${summary.hashTable.collisions} collisions`} />
          <StatCard label="Case Queue" value={summary.queue.size} helper="FIFO linked" />
          <StatCard label="Reversal Stack" value={summary.stack.size} helper="LIFO linked" />
          <StatCard
            label="Graph Nodes / Edges"
            value={`${summary.graph.nodes} / ${summary.graph.edges}`}
            helper={`${summary.graph.reciprocalPairs.length} reciprocal`}
          />
        </div>
      )}

      {/* BST + Graph BFS Search */}
      <div className="bg-white border border-[#E4E6E0] rounded-lg p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-[#1F241D]">BST Account Lookup &amp; Graph BFS Reachability</h2>
          <p className="text-[11px] text-[#838A7C]">
            Counts exact BST comparisons, highlights the traversal path in the BST node tree, and runs BFS in the Directed Graph.
          </p>
        </div>
        <form onSubmit={handleSearch} className="flex flex-wrap gap-2">
          <input
            type="text"
            value={searchKey}
            onChange={(e) => setSearchKey(e.target.value)}
            placeholder="Enter account number (e.g. FS0000001001 or FD0000002001)"
            className="h-9 px-3 text-xs font-mono border border-[#D3D6CD] rounded-md w-80 max-w-full"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 h-9 px-4 bg-[#6B7A3A] text-white text-xs font-semibold rounded-md cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" /> Search BST &amp; BFS
          </button>
        </form>

        {searchResult && (
          <div className="bg-[#FAFBF9] border border-[#E4E6E0] rounded-md p-4 text-xs space-y-2">
            <div className="flex flex-wrap gap-4">
              <span><strong>Engine:</strong> {searchResult.engine}</span>
              <span><strong>Found:</strong> {searchResult.found ? 'Yes' : 'No'}</span>
              <span><strong>Comparisons:</strong> <span className="tabular-nums font-semibold">{searchResult.comparisons}</span></span>
              <span><strong>BST Size / Height:</strong> {searchResult.bstSize} / {searchResult.bstHeight}</span>
            </div>
            {searchResult.found && (
              <div>
                <strong>Account:</strong> <span className="font-mono">{searchResult.key}</span> — {searchResult.label} ({formatPKR(searchResult.value)})
              </div>
            )}
            <div>
              <strong>BFS Reachable Accounts:</strong>{' '}
              {searchResult.reachableAccounts.length > 0
                ? searchResult.reachableAccounts.join(' → ')
                : 'None'}
            </div>
          </div>
        )}
      </div>

      {/* Interactive Node Visualization Tabs */}
      {summary && (
        <div className="bg-white border border-[#E4E6E0] rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap gap-2 border-b border-[#EFF0EC] pb-3">
            {[
              { id: 'db-linked-list', label: '1. Linked List Database (Nodes)' },
              { id: 'bst-graph', label: '2. BST & Graph (Tree + Network Nodes)' },
              { id: 'max-heap', label: '3. Max-Heap (Priority Tree)' },
              { id: 'hash-table', label: '4. Hash Table (Chained Nodes)' },
              { id: 'linear', label: '5. Stack, Queue & Txn List (Nodes)' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as DsaTab)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                  activeTab === tab.id
                    ? 'bg-[#6B7A3A] text-white'
                    : 'bg-[#FAFBF9] text-[#5F6659] border border-[#E4E6E0] hover:bg-[#EFF0EC]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'db-linked-list' && (
            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-[#1F241D]">
                  Doubly Linked List Database (HEAD ⇄ Nodes ⇄ TAIL)
                </h3>
                <p className="text-[11px] text-[#838A7C]">
                  Every database entity (Accounts, Transactions, Cases, Reversals) is stored as a doubly linked node with{' '}
                  <span className="font-mono">prev*</span> and <span className="font-mono">next*</span> pointers. Click any node to inspect its pointers.
                </p>
              </div>
              <LinkedListDbVisualizer
                nodes={summary.databaseLinkedList.nodes}
                headId={summary.databaseLinkedList.headId}
                tailId={summary.databaseLinkedList.tailId}
                sorted={summary.databaseLinkedList.sorted}
                onToggleSort={() => setSortDb((prev) => !prev)}
              />
            </div>
          )}

          {activeTab === 'bst-graph' && (
            <div className="space-y-6">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-[#1F241D]">Binary Search Tree (Account Lookup Nodes)</h3>
                <p className="text-[11px] text-[#838A7C]">
                  Click any tree node to run a C++ BST search &amp; Graph BFS from that account.
                </p>
                <BstNodeVisualizer
                  nodes={summary.bst.treeNodes}
                  rootKey={summary.bst.rootKey}
                  visitedPath={searchResult?.visitedPath}
                  onSelectKey={(k) => void handleBstNodeClick(k)}
                />
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-[#1F241D]">
                  Directed Graph (Money Flow Network Nodes &amp; Reciprocal Cycles)
                </h3>
                <p className="text-[11px] text-[#838A7C]">
                  Red edges indicate reciprocal links (A ↔ B). Green nodes indicate BFS-reachable accounts from your last search. Click any node to inspect degree &amp; flow.
                </p>
                <GraphNodeVisualizer
                  nodeList={summary.graph.nodeList}
                  edgeList={summary.graph.edgeList}
                  reciprocalPairs={summary.graph.reciprocalPairs}
                  highlightedAccounts={searchResult?.reachableAccounts}
                />
              </div>
            </div>
          )}

          {activeTab === 'max-heap' && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#1F241D]">Binary Max-Heap (High-Risk Fraud Priority Queue)</h3>
              <p className="text-[11px] text-[#838A7C]">
                Root node [0] always holds the highest risk score transaction. Parent = ⌊(i-1)/2⌋, Left = 2i+1, Right = 2i+2.
              </p>
              <MaxHeapNodeVisualizer nodes={summary.maxHeap.nodes} />
            </div>
          )}

          {activeTab === 'hash-table' && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#1F241D]">Hash Table (Separate Chaining with Linked Lists)</h3>
              <p className="text-[11px] text-[#838A7C]">
                11 buckets using polynomial rolling hash. Collisions are resolved via linked-list chaining (amber nodes).
              </p>
              <HashTableNodeVisualizer
                buckets={summary.hashTable.buckets}
                collisions={summary.hashTable.collisions}
                loadFactor={summary.hashTable.loadFactor}
              />
            </div>
          )}

          {activeTab === 'linear' && (
            <div className="space-y-5">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-[#1F241D]">LIFO Reversal Stack (Linked Nodes)</h3>
                <LinearNodeChainVisualizer headLabel="TOP" items={summary.stack.items} />
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-[#1F241D]">FIFO Investigation Case Queue (Linked Nodes)</h3>
                <LinearNodeChainVisualizer headLabel="FRONT" items={summary.queue.items} />
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-[#1F241D]">Singly Linked List — Chronological Transactions (Nodes)</h3>
                <LinearNodeChainVisualizer
                  headLabel="HEAD"
                  items={summary.linkedList.headItems.map((tx) => ({
                    nodeId: tx.nodeId,
                    nextNodeId: tx.nextNodeId,
                    id: tx.id,
                    info: `${tx.sender} → ${tx.receiver} (${formatPKR(tx.amount)})`,
                  }))}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

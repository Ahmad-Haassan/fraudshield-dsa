import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, ArrowRight, ArrowDownUp } from 'lucide-react';
import { formatPKR } from '../utils/format';
import type {
  DsaBstNode,
  DsaDbNode,
  DsaGraphEdge,
  DsaGraphNode,
  DsaHashNode,
  DsaHeapNode,
} from '../types';

const TABLE_COLORS: Record<string, string> = {
  ACC: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  TXN: 'bg-sky-50 text-sky-800 border-sky-200',
  CASE: 'bg-amber-50 text-amber-800 border-amber-200',
  REV: 'bg-rose-50 text-rose-800 border-rose-200',
};

// 1. Doubly Linked List Database Node Chain
export const LinkedListDbVisualizer: React.FC<{
  nodes: DsaDbNode[];
  headId: string;
  tailId: string;
  sorted: boolean;
  onToggleSort: () => void;
}> = ({ nodes, headId, tailId, sorted, onToggleSort }) => {
  const [tableFilter, setTableFilter] = useState<string>('ALL');
  const [reverseOrder, setReverseOrder] = useState(false);
  const [selectedNode, setSelectedNode] = useState<DsaDbNode | null>(null);

  const visibleNodes = useMemo(() => {
    const filtered = tableFilter === 'ALL' ? nodes : nodes.filter((n) => n.table === tableFilter);
    return reverseOrder ? [...filtered].reverse() : filtered;
  }, [nodes, tableFilter, reverseOrder]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {['ALL', 'ACC', 'TXN', 'CASE', 'REV'].map((tbl) => (
            <button
              key={tbl}
              type="button"
              onClick={() => setTableFilter(tbl)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded border cursor-pointer transition-colors ${
                tableFilter === tbl
                  ? 'bg-[#6B7A3A] text-white border-[#6B7A3A]'
                  : 'bg-[#FAFBF9] text-[#5F6659] border-[#D3D6CD] hover:bg-[#EFF0EC]'
              }`}
            >
              {tbl}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setReverseOrder((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded border border-[#D3D6CD] bg-white text-[#1F241D] hover:bg-[#FAFBF9] cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            {reverseOrder ? 'TAIL → HEAD' : 'HEAD → TAIL'}
          </button>
          <button
            type="button"
            onClick={onToggleSort}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded border cursor-pointer ${
              sorted
                ? 'bg-[#6B7A3A] text-white border-[#6B7A3A]'
                : 'bg-white text-[#1F241D] border-[#D3D6CD] hover:bg-[#FAFBF9]'
            }`}
          >
            <ArrowDownUp className="w-3.5 h-3.5" />
            {sorted ? 'Merge Sorted (Value ↓)' : 'Run Merge Sort (Value ↓)'}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3 text-[11px] font-mono text-[#5F6659] bg-[#FAFBF9] border border-[#E4E6E0] rounded px-3 py-2">
        <span><strong>HEAD:</strong> {headId}</span>
        <span>•</span>
        <span><strong>TAIL:</strong> {tailId}</span>
        <span>•</span>
        <span><strong>Showing:</strong> {visibleNodes.length} nodes</span>
      </div>

      {/* Horizontal / Wrapping Node Chain */}
      <div className="overflow-x-auto pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2 py-1 text-[10px] font-mono font-bold bg-[#1F241D] text-white rounded">
            {reverseOrder ? 'TAIL' : 'HEAD'}
          </span>
          <ArrowRight className="w-4 h-4 text-[#838A7C] shrink-0" />

          {visibleNodes.length === 0 ? (
            <span className="text-xs text-[#838A7C] font-mono">NULL</span>
          ) : (
            visibleNodes.map((node, idx) => {
              const isSelected = selectedNode?.nodeId === node.nodeId;
              const badgeCls = TABLE_COLORS[node.table] ?? 'bg-gray-50 text-gray-800 border-gray-200';
              return (
                <React.Fragment key={node.nodeId}>
                  <button
                    type="button"
                    onClick={() => setSelectedNode(node)}
                    className={`text-left rounded-lg border p-2.5 min-w-[175px] max-w-[210px] transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#6B7A3A] ring-2 ring-[#6B7A3A]/20 bg-[#F4F6EE]'
                        : 'border-[#D3D6CD] bg-white hover:border-[#6B7A3A]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="font-mono text-[10px] font-bold text-[#6B7A3A]">{node.nodeId}</span>
                      <span className={`px-1.5 py-0.5 text-[9px] font-bold rounded border ${badgeCls}`}>
                        {node.table}
                      </span>
                    </div>
                    <div className="font-mono text-xs font-semibold text-[#1F241D] truncate" title={node.key}>
                      {node.key}
                    </div>
                    <div className="text-[11px] text-[#5F6659] truncate" title={node.label}>
                      {node.label}
                    </div>
                    {node.value > 0 && (
                      <div className="text-[11px] font-semibold tabular-nums text-[#1F241D] mt-0.5">
                        {formatPKR(node.value)}
                      </div>
                    )}
                    <div className="mt-1.5 pt-1 border-t border-[#EFF0EC] flex justify-between text-[9px] font-mono text-[#838A7C]">
                      <span>◀ {node.prevNodeId}</span>
                      <span>{node.nextNodeId} ▶</span>
                    </div>
                  </button>
                  {idx < visibleNodes.length - 1 && (
                    <ArrowLeftRight className="w-4 h-4 text-[#6B7A3A] shrink-0" />
                  )}
                </React.Fragment>
              );
            })
          )}

          <ArrowRight className="w-4 h-4 text-[#838A7C] shrink-0" />
          <span className="px-2 py-1 text-[10px] font-mono font-bold bg-[#EFF0EC] text-[#5F6659] rounded border border-[#D3D6CD]">
            NULL
          </span>
        </div>
      </div>

      {selectedNode && (
        <div className="bg-[#FAFBF9] border border-[#D3D6CD] rounded-md p-3.5 text-xs space-y-1">
          <div className="font-semibold text-[#1F241D]">
            Node Inspector — <span className="font-mono text-[#6B7A3A]">{selectedNode.nodeId}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-mono text-[11px]">
            <div><span className="text-[#838A7C]">table:</span> {selectedNode.table}</div>
            <div><span className="text-[#838A7C]">key:</span> {selectedNode.key}</div>
            <div><span className="text-[#838A7C]">prev*:</span> {selectedNode.prevNodeId}</div>
            <div><span className="text-[#838A7C]">next*:</span> {selectedNode.nextNodeId}</div>
          </div>
          <div className="text-[11px] text-[#5F6659] pt-1">
            <strong>Data:</strong> {selectedNode.label} • <strong>Value:</strong> {formatPKR(selectedNode.value)} • <strong>Meta:</strong> {selectedNode.meta}
          </div>
        </div>
      )}
    </div>
  );
};

// 2. Binary Search Tree (BST) Node Diagram
export const BstNodeVisualizer: React.FC<{
  nodes: DsaBstNode[];
  rootKey: string;
  visitedPath?: string[];
  onSelectKey?: (key: string) => void;
}> = ({ nodes, rootKey, visitedPath = [], onSelectKey }) => {
  const layout = useMemo(() => {
    const map = new Map<string, DsaBstNode>();
    nodes.forEach((n) => map.set(n.key, n));
    const positions = new Map<string, { x: number; y: number; node: DsaBstNode }>();
    let xCounter = 0;

    const inorder = (key: string, depth: number) => {
      if (!key) return;
      const n = map.get(key);
      if (!n) return;
      inorder(n.leftKey, depth + 1);
      positions.set(key, { x: xCounter++, y: depth, node: n });
      inorder(n.rightKey, depth + 1);
    };
    inorder(rootKey, 0);

    const totalX = Math.max(xCounter, 1);
    const maxDepth = nodes.reduce((acc, n) => Math.max(acc, n.depth), 0);
    const width = Math.max(640, totalX * 125);
    const height = Math.max(220, (maxDepth + 1) * 90 + 40);

    const coords = new Map<string, { cx: number; cy: number; node: DsaBstNode }>();
    positions.forEach((pos, k) => {
      const cx = ((pos.x + 0.5) / totalX) * (width - 60) + 30;
      const cy = pos.y * 85 + 48;
      coords.set(k, { cx, cy, node: pos.node });
    });

    return { width, height, coords };
  }, [nodes, rootKey]);

  const visitedSet = new Set(visitedPath);

  if (nodes.length === 0) {
    return <p className="text-xs text-[#838A7C]">BST is empty.</p>;
  }

  return (
    <div className="space-y-2">
      {visitedPath.length > 0 && (
        <div className="text-[11px] font-mono bg-[#F4F6EE] border border-[#6B7A3A]/30 rounded px-3 py-1.5 text-[#1F241D]">
          <strong>BST Traversal Path:</strong> {visitedPath.join(' → ')}
        </div>
      )}
      <div className="overflow-x-auto border border-[#E4E6E0] rounded-lg bg-[#FAFBF9]">
        <svg width={layout.width} height={layout.height} className="mx-auto block">
          {/* Edges */}
          {Array.from(layout.coords.values()).map(({ cx, cy, node }) => {
            const left = node.leftKey ? layout.coords.get(node.leftKey) : undefined;
            const right = node.rightKey ? layout.coords.get(node.rightKey) : undefined;
            return (
              <g key={`edges-${node.key}`}>
                {left && (
                  <line
                    x1={cx}
                    y1={cy}
                    x2={left.cx}
                    y2={left.cy}
                    stroke={visitedSet.has(node.key) && visitedSet.has(left.node.key) ? '#6B7A3A' : '#CBD0C4'}
                    strokeWidth={visitedSet.has(node.key) && visitedSet.has(left.node.key) ? 2.5 : 1.5}
                  />
                )}
                {right && (
                  <line
                    x1={cx}
                    y1={cy}
                    x2={right.cx}
                    y2={right.cy}
                    stroke={visitedSet.has(node.key) && visitedSet.has(right.node.key) ? '#6B7A3A' : '#CBD0C4'}
                    strokeWidth={visitedSet.has(node.key) && visitedSet.has(right.node.key) ? 2.5 : 1.5}
                  />
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {Array.from(layout.coords.values()).map(({ cx, cy, node }) => {
            const isVisited = visitedSet.has(node.key);
            const isTarget = visitedPath.length > 0 && visitedPath[visitedPath.length - 1] === node.key;
            return (
              <g
                key={node.key}
                transform={`translate(${cx}, ${cy})`}
                onClick={() => onSelectKey?.(node.key)}
                className="cursor-pointer"
              >
                <rect
                  x={-54}
                  y={-24}
                  width={108}
                  height={48}
                  rx={8}
                  fill={isTarget ? '#6B7A3A' : isVisited ? '#EEF2E3' : '#FFFFFF'}
                  stroke={isTarget || isVisited ? '#6B7A3A' : '#C8CDC0'}
                  strokeWidth={isTarget || isVisited ? 2 : 1.25}
                />
                <text
                  textAnchor="middle"
                  y={-4}
                  fontSize={10}
                  fontFamily="monospace"
                  fontWeight={700}
                  fill={isTarget ? '#FFFFFF' : '#1F241D'}
                >
                  {node.key.length > 13 ? `${node.key.slice(0, 12)}…` : node.key}
                </text>
                <text
                  textAnchor="middle"
                  y={12}
                  fontSize={9}
                  fontFamily="sans-serif"
                  fill={isTarget ? '#E7ECD9' : '#5F6659'}
                >
                  {formatPKR(node.value)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

// 3. Max-Heap Binary Tree Node Diagram
export const MaxHeapNodeVisualizer: React.FC<{ nodes: DsaHeapNode[] }> = ({ nodes }) => {
  const layout = useMemo(() => {
    const n = nodes.length;
    if (n === 0) return { width: 600, height: 180, coords: [] as { cx: number; cy: number; node: DsaHeapNode }[] };
    const maxLevel = Math.floor(Math.log2(n));
    const width = Math.max(660, Math.pow(2, maxLevel) * 115);
    const height = (maxLevel + 1) * 90 + 40;

    const coords = nodes.map((node) => {
      const level = Math.floor(Math.log2(node.index + 1));
      const posInLevel = node.index - (Math.pow(2, level) - 1);
      const nodesInLevel = Math.pow(2, level);
      const cx = ((posInLevel + 0.5) / nodesInLevel) * (width - 40) + 20;
      const cy = level * 85 + 48;
      return { cx, cy, node };
    });

    return { width, height, coords };
  }, [nodes]);

  if (nodes.length === 0) {
    return <p className="text-xs text-[#838A7C]">Max-Heap is empty.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto border border-[#E4E6E0] rounded-lg bg-[#FAFBF9]">
        <svg width={layout.width} height={layout.height} className="mx-auto block">
          {layout.coords.map(({ cx, cy, node }) => {
            const left = node.leftIndex >= 0 ? layout.coords[node.leftIndex] : undefined;
            const right = node.rightIndex >= 0 ? layout.coords[node.rightIndex] : undefined;
            return (
              <g key={`heap-edges-${node.index}`}>
                {left && <line x1={cx} y1={cy} x2={left.cx} y2={left.cy} stroke="#CBD0C4" strokeWidth={1.5} />}
                {right && <line x1={cx} y1={cy} x2={right.cx} y2={right.cy} stroke="#CBD0C4" strokeWidth={1.5} />}
              </g>
            );
          })}
          {layout.coords.map(({ cx, cy, node }) => {
            const isHigh = node.riskScore >= 70;
            const isMed = node.riskScore >= 40 && node.riskScore < 70;
            const fill = isHigh ? '#FEF2F2' : isMed ? '#FFFBEB' : '#FFFFFF';
            const stroke = isHigh ? '#DC2626' : isMed ? '#D97706' : '#6B7A3A';
            return (
              <g key={`heap-node-${node.index}`} transform={`translate(${cx}, ${cy})`}>
                <rect x={-50} y={-25} width={100} height={50} rx={8} fill={fill} stroke={stroke} strokeWidth={1.5} />
                <text textAnchor="middle" y={-6} fontSize={10} fontFamily="monospace" fontWeight={700} fill="#1F241D">
                  [{node.index}] Risk {node.riskScore}
                </text>
                <text textAnchor="middle" y={10} fontSize={9} fontFamily="monospace" fill="#5F6659">
                  {node.id}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Heap Array Representation */}
      <div className="flex flex-wrap gap-1.5">
        {nodes.map((hn) => (
          <div
            key={hn.index}
            className="px-2.5 py-1.5 rounded border border-[#D3D6CD] bg-white text-[10px] font-mono"
          >
            <span className="font-bold text-[#6B7A3A]">[{hn.index}]</span> {hn.id} (Risk:{hn.riskScore})
          </div>
        ))}
      </div>
    </div>
  );
};

// 4. Directed Graph Account Network (Nodes & Edges)
export const GraphNodeVisualizer: React.FC<{
  nodeList: DsaGraphNode[];
  edgeList: DsaGraphEdge[];
  reciprocalPairs: { from: string; to: string }[];
  highlightedAccounts?: string[];
}> = ({ nodeList, edgeList, reciprocalPairs, highlightedAccounts = [] }) => {
  const [selectedNode, setSelectedNode] = useState<DsaGraphNode | null>(null);

  const layout = useMemo(() => {
    const count = nodeList.length;
    const width = 680;
    const height = 340;
    const cx0 = width / 2;
    const cy0 = height / 2;
    const rx = 230;
    const ry = 120;

    const pos = new Map<string, { x: number; y: number }>();
    nodeList.forEach((n, idx) => {
      const angle = (2 * Math.PI * idx) / Math.max(count, 1) - Math.PI / 2;
      pos.set(n.id, {
        x: cx0 + rx * Math.cos(angle),
        y: cy0 + ry * Math.sin(angle),
      });
    });

    return { width, height, pos };
  }, [nodeList]);

  const highlightSet = new Set(highlightedAccounts);
  const reciprocalSet = new Set<string>();
  reciprocalPairs.forEach((p) => {
    reciprocalSet.add(`${p.from}|${p.to}`);
    reciprocalSet.add(`${p.to}|${p.from}`);
  });

  if (nodeList.length === 0) {
    return <p className="text-xs text-[#838A7C]">Graph has no edges yet.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto border border-[#E4E6E0] rounded-lg bg-[#FAFBF9]">
        <svg width={layout.width} height={layout.height} className="mx-auto block">
          <defs>
            <marker id="arrow-normal" markerWidth="8" markerHeight="8" refX="26" refY="3" orient="auto">
              <path d="M0,0 L0,6 L7,3 z" fill="#838A7C" />
            </marker>
            <marker id="arrow-cycle" markerWidth="8" markerHeight="8" refX="26" refY="3" orient="auto">
              <path d="M0,0 L0,6 L7,3 z" fill="#DC2626" />
            </marker>
          </defs>

          {edgeList.slice(0, 40).map((e, idx) => {
            const p1 = layout.pos.get(e.from);
            const p2 = layout.pos.get(e.to);
            if (!p1 || !p2) return null;
            const isCycle = reciprocalSet.has(`${e.from}|${e.to}`);
            return (
              <line
                key={`${e.txnId}-${idx}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={isCycle ? '#DC2626' : '#A9B0A0'}
                strokeWidth={isCycle ? 2 : 1.3}
                strokeOpacity={0.75}
                markerEnd={isCycle ? 'url(#arrow-cycle)' : 'url(#arrow-normal)'}
              />
            );
          })}

          {nodeList.map((n) => {
            const p = layout.pos.get(n.id);
            if (!p) return null;
            const isHi = highlightSet.has(n.id);
            const isSel = selectedNode?.id === n.id;
            return (
              <g
                key={n.id}
                transform={`translate(${p.x}, ${p.y})`}
                onClick={() => setSelectedNode(n)}
                className="cursor-pointer"
              >
                <circle
                  r={22}
                  fill={isSel ? '#1F241D' : isHi ? '#6B7A3A' : '#FFFFFF'}
                  stroke={isHi || isSel ? '#6B7A3A' : '#838A7C'}
                  strokeWidth={2}
                />
                <text
                  textAnchor="middle"
                  y={3}
                  fontSize={8.5}
                  fontFamily="monospace"
                  fontWeight={700}
                  fill={isSel || isHi ? '#FFFFFF' : '#1F241D'}
                >
                  {n.id.length > 9 ? n.id.slice(-7) : n.id}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {selectedNode && (
        <div className="bg-[#FAFBF9] border border-[#D3D6CD] rounded-md p-3 text-xs flex flex-wrap gap-4 font-mono">
          <span><strong>Node:</strong> {selectedNode.id}</span>
          <span><strong>In-Degree:</strong> {selectedNode.inDegree}</span>
          <span><strong>Out-Degree:</strong> {selectedNode.outDegree}</span>
          <span><strong>Sent:</strong> {formatPKR(selectedNode.totalSent)}</span>
          <span><strong>Received:</strong> {formatPKR(selectedNode.totalReceived)}</span>
        </div>
      )}
    </div>
  );
};

// 5. Hash Table Separate Chaining (Buckets -> Linked List Nodes)
export const HashTableNodeVisualizer: React.FC<{
  buckets: { index: number; chain: DsaHashNode[] }[];
  collisions: number;
  loadFactor: number;
}> = ({ buckets, collisions, loadFactor }) => {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-4 text-xs font-mono text-[#5F6659] bg-[#FAFBF9] border border-[#E4E6E0] rounded px-3 py-2">
        <span><strong>Buckets:</strong> {buckets.length}</span>
        <span><strong>Collisions:</strong> {collisions}</span>
        <span><strong>Load Factor:</strong> {loadFactor}</span>
      </div>
      <div className="space-y-2">
        {buckets.map((b) => (
          <div key={b.index} className="flex flex-wrap items-center gap-2 text-xs">
            <span className="w-12 text-center py-1 font-mono font-bold bg-[#1F241D] text-white rounded text-[11px]">
              [{b.index}]
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#838A7C]" />
            {b.chain.length === 0 ? (
              <span className="font-mono text-[11px] text-[#838A7C]">NULL</span>
            ) : (
              b.chain.map((node, idx) => (
                <React.Fragment key={`${node.key}-${idx}`}>
                  <div
                    className={`px-2.5 py-1 rounded border text-[11px] font-mono ${
                      b.chain.length > 1
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-white border-[#D3D6CD] text-[#1F241D]'
                    }`}
                  >
                    <span className="font-bold">{node.key}</span> ({node.table})
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#6B7A3A]" />
                </React.Fragment>
              ))
            )}
            {b.chain.length > 0 && (
              <span className="font-mono text-[10px] text-[#838A7C]">NULL</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

// 6. Linear Node Chain (Stack / Queue / Singly Linked List)
export const LinearNodeChainVisualizer: React.FC<{
  headLabel: string;
  items: { nodeId: string; nextNodeId: string; id: string; info: string }[];
}> = ({ headLabel, items }) => {
  if (items.length === 0) {
    return <p className="text-xs text-[#838A7C]">Structure is empty (HEAD → NULL).</p>;
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="px-2 py-1 text-[10px] font-mono font-bold bg-[#6B7A3A] text-white rounded">
        {headLabel}
      </span>
      <ArrowRight className="w-3.5 h-3.5 text-[#838A7C]" />
      {items.map((item, idx) => (
        <React.Fragment key={`${item.nodeId}-${idx}`}>
          <div className="px-2.5 py-1.5 rounded-md border border-[#D3D6CD] bg-[#FAFBF9] text-[11px]">
            <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[#6B7A3A] font-bold">
              <span>{item.nodeId}</span>
              <span className="text-[#838A7C]">→ {item.nextNodeId}</span>
            </div>
            <div className="font-mono font-semibold text-[#1F241D]">{item.id}</div>
            <div className="text-[10px] text-[#5F6659]">{item.info}</div>
          </div>
          {idx < items.length - 1 && <ArrowRight className="w-3.5 h-3.5 text-[#6B7A3A]" />}
        </React.Fragment>
      ))}
      <ArrowRight className="w-3.5 h-3.5 text-[#838A7C]" />
      <span className="px-2 py-1 text-[10px] font-mono font-bold bg-[#EFF0EC] text-[#5F6659] rounded border border-[#D3D6CD]">
        NULL
      </span>
    </div>
  );
};

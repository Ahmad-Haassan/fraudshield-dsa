import type {
  Account,
  DsaBstNode,
  DsaDbNode,
  DsaGraphEdge,
  DsaGraphNode,
  DsaHashNode,
  DsaHeapNode,
  DsaSearchResult,
  DsaSummary,
  InvestigationCase,
  Reversal,
  Transaction,
} from '../src/types';

// Doubly Linked List Node for the in-memory Database
export class DbListNode {
  nodeId: string;
  table: string;
  key: string;
  label: string;
  value: number;
  meta: string;
  prev: DbListNode | null = null;
  next: DbListNode | null = null;

  constructor(nodeId: string, table: string, key: string, label: string, value: number, meta: string) {
    this.nodeId = nodeId;
    this.table = table;
    this.key = key;
    this.label = label;
    this.value = value;
    this.meta = meta;
  }
}

export class DoublyLinkedListDatabase {
  head: DbListNode | null = null;
  tail: DbListNode | null = null;
  size = 0;
  private seq = 1;

  private nextAddr(): string {
    return `0x${(0x1000 + this.seq++ * 0x10).toString(16).toUpperCase()}`;
  }

  append(table: string, key: string, label: string, value: number, meta: string): DbListNode {
    const node = new DbListNode(this.nextAddr(), table, key, label, value, meta);
    if (!this.tail) {
      this.head = this.tail = node;
    } else {
      this.tail.next = node;
      node.prev = this.tail;
      this.tail = node;
    }
    this.size++;
    return node;
  }

  private splitHalf(source: DbListNode): DbListNode | null {
    let slow: DbListNode = source;
    let fast: DbListNode | null = source.next;
    while (fast && fast.next) {
      slow = slow.next!;
      fast = fast.next.next;
    }
    const mid = slow.next;
    slow.next = null;
    if (mid) mid.prev = null;
    return mid;
  }

  private mergeDesc(a: DbListNode | null, b: DbListNode | null): DbListNode | null {
    if (!a) return b;
    if (!b) return a;
    if (a.value >= b.value) {
      a.next = this.mergeDesc(a.next, b);
      if (a.next) a.next.prev = a;
      a.prev = null;
      return a;
    }
    b.next = this.mergeDesc(a, b.next);
    if (b.next) b.next.prev = b;
    b.prev = null;
    return b;
  }

  private mergeSortRec(node: DbListNode | null): DbListNode | null {
    if (!node || !node.next) return node;
    const second = this.splitHalf(node);
    const left = this.mergeSortRec(node);
    const right = this.mergeSortRec(second);
    return this.mergeDesc(left, right);
  }

  sortByValueDesc(): void {
    if (!this.head || !this.head.next) return;
    this.head = this.mergeSortRec(this.head);
    let cur = this.head;
    while (cur && cur.next) cur = cur.next;
    this.tail = cur;
  }

  toNodes(limit = 40): DsaDbNode[] {
    const out: DsaDbNode[] = [];
    let cur = this.head;
    while (cur && out.length < limit) {
      out.push({
        nodeId: cur.nodeId,
        prevNodeId: cur.prev ? cur.prev.nodeId : 'NULL',
        nextNodeId: cur.next ? cur.next.nodeId : 'NULL',
        table: cur.table,
        key: cur.key,
        label: cur.label,
        value: cur.value,
        meta: cur.meta,
      });
      cur = cur.next;
    }
    return out;
  }
}

interface BstInternalNode {
  key: string;
  label: string;
  value: number;
  left: BstInternalNode | null;
  right: BstInternalNode | null;
}

class FallbackBst {
  root: BstInternalNode | null = null;
  count = 0;

  insert(key: string, label: string, value: number): void {
    const insertRec = (node: BstInternalNode | null): BstInternalNode => {
      if (!node) {
        this.count++;
        return { key, label, value, left: null, right: null };
      }
      if (key < node.key) node.left = insertRec(node.left);
      else if (key > node.key) node.right = insertRec(node.right);
      else {
        node.label = label;
        node.value = value;
      }
      return node;
    };
    this.root = insertRec(this.root);
  }

  height(): number {
    const h = (n: BstInternalNode | null): number => (n ? 1 + Math.max(h(n.left), h(n.right)) : 0);
    return h(this.root);
  }

  search(target: string) {
    let cur = this.root;
    let comparisons = 0;
    const visitedPath: string[] = [];
    while (cur) {
      comparisons++;
      visitedPath.push(cur.key);
      if (target === cur.key) {
        return {
          found: true,
          key: cur.key,
          label: cur.label,
          value: cur.value,
          comparisons,
          visitedPath,
        };
      }
      cur = target < cur.key ? cur.left : cur.right;
    }
    return {
      found: false,
      key: '',
      label: '',
      value: 0,
      comparisons,
      visitedPath,
    };
  }

  exportLevelOrder(): DsaBstNode[] {
    if (!this.root) return [];
    const out: DsaBstNode[] = [];
    const q: { node: BstInternalNode; depth: number }[] = [{ node: this.root, depth: 0 }];
    while (q.length > 0) {
      const { node, depth } = q.shift()!;
      out.push({
        key: node.key,
        label: node.label,
        value: node.value,
        leftKey: node.left ? node.left.key : '',
        rightKey: node.right ? node.right.key : '',
        depth,
      });
      if (node.left) q.push({ node: node.left, depth: depth + 1 });
      if (node.right) q.push({ node: node.right, depth: depth + 1 });
    }
    return out;
  }
}

export function buildFallbackDsaSummary(
  data: {
    accounts: Account[];
    transactions: Transaction[];
    cases: InvestigationCase[];
    reversals: Reversal[];
  },
  sortDb = false
): DsaSummary {
  const db = new DoublyLinkedListDatabase();
  const bst = new FallbackBst();
  const BUCKETS = 11;
  const buckets: DsaHashNode[][] = Array.from({ length: BUCKETS }, () => []);
  let hashSize = 0;
  let collisions = 0;

  const hashKey = (key: string): number => {
    let h = 0;
    for (let i = 0; i < key.length; i++) {
      h = (h * 31 + key.charCodeAt(i)) % BUCKETS;
    }
    return h;
  };

  const hashInsert = (key: string, table: string, label: string, value: number) => {
    const idx = hashKey(key);
    if (buckets[idx].length > 0) collisions++;
    buckets[idx].unshift({ key, table, label, value });
    hashSize++;
  };

  for (const a of data.accounts) {
    const val = Math.round(a.balance);
    bst.insert(a.accountNumber, a.holderName, val);
    db.append('ACC', a.accountNumber, a.holderName, val, 'Account');
    hashInsert(a.accountNumber, 'ACC', a.holderName, val);
  }

  const orderedTxns = [...data.transactions].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  // Max-Heap
  const heapRaw: { id: string; label: string; riskScore: number; amount: number; status: string }[] = [];
  const pushHeap = (item: { id: string; label: string; riskScore: number; amount: number; status: string }) => {
    heapRaw.push(item);
    let idx = heapRaw.length - 1;
    while (idx > 0) {
      const parent = Math.floor((idx - 1) / 2);
      if (
        heapRaw[idx].riskScore > heapRaw[parent].riskScore ||
        (heapRaw[idx].riskScore === heapRaw[parent].riskScore && heapRaw[idx].amount > heapRaw[parent].amount)
      ) {
        [heapRaw[idx], heapRaw[parent]] = [heapRaw[parent], heapRaw[idx]];
        idx = parent;
      } else {
        break;
      }
    }
  };

  // Directed Graph
  const graphNodes = new Set<string>();
  const adj = new Map<string, { to: string; amount: number; txnId: string }[]>();
  const inDeg = new Map<string, number>();
  const outDeg = new Map<string, number>();
  const sentSum = new Map<string, number>();
  const recvSum = new Map<string, number>();
  const edgeList: DsaGraphEdge[] = [];

  for (const t of orderedTxns) {
    const amt = Math.round(t.amount);
    const label = `${t.sender} -> ${t.receiver}`;
    db.append('TXN', t.id, label, amt, t.status);
    hashInsert(t.id, 'TXN', label, amt);
    pushHeap({ id: t.id, label, riskScore: t.riskScore ?? 0, amount: amt, status: t.status });

    graphNodes.add(t.sender);
    graphNodes.add(t.receiver);
    if (!adj.has(t.sender)) adj.set(t.sender, []);
    adj.get(t.sender)!.push({ to: t.receiver, amount: amt, txnId: t.id });
    outDeg.set(t.sender, (outDeg.get(t.sender) ?? 0) + 1);
    inDeg.set(t.receiver, (inDeg.get(t.receiver) ?? 0) + 1);
    sentSum.set(t.sender, (sentSum.get(t.sender) ?? 0) + amt);
    recvSum.set(t.receiver, (recvSum.get(t.receiver) ?? 0) + amt);
    edgeList.push({ from: t.sender, to: t.receiver, amount: amt, txnId: t.id });
  }

  const activeCases = data.cases.filter((c) => c.status !== 'CLOSED');
  const queueItems = activeCases.map((c, idx) => {
    const info = `${c.status} · ${c.assignedTo}`;
    db.append('CASE', c.id, info, 0, 'Case');
    return {
      nodeId: `Q${idx + 1}`,
      nextNodeId: idx + 1 < activeCases.length ? `Q${idx + 2}` : 'NULL',
      id: c.id,
      info,
    };
  });

  // LIFO Stack (last pushed is top)
  const stackNodesRev = [...data.reversals].reverse();
  data.reversals.forEach((r) => {
    db.append('REV', r.id, `${r.txnId} · ${r.status}`, 0, 'Reversal');
  });
  const stackItems = stackNodesRev.map((r, idx) => ({
    nodeId: `S${stackNodesRev.length - idx}`,
    nextNodeId: idx + 1 < stackNodesRev.length ? `S${stackNodesRev.length - idx - 1}` : 'NULL',
    id: r.id,
    info: `${r.txnId} · ${r.status}`,
  }));

  if (sortDb) {
    db.sortByValueDesc();
  }

  const heapLimit = Math.min(heapRaw.length, 15);
  const maxHeapNodes: DsaHeapNode[] = heapRaw.slice(0, heapLimit).map((hn, i) => ({
    index: i,
    parentIndex: i === 0 ? -1 : Math.floor((i - 1) / 2),
    leftIndex: 2 * i + 1 < heapLimit ? 2 * i + 1 : -1,
    rightIndex: 2 * i + 2 < heapLimit ? 2 * i + 2 : -1,
    ...hn,
  }));

  const reciprocalPairs: { from: string; to: string }[] = [];
  const seenPairs = new Set<string>();
  for (const [a, edges] of adj.entries()) {
    for (const e of edges) {
      const b = e.to;
      if (a === b) continue;
      const back = adj.get(b)?.some((be) => be.to === a);
      if (back) {
        const lo = a < b ? a : b;
        const hi = a < b ? b : a;
        const sig = `${lo}|${hi}`;
        if (!seenPairs.has(sig)) {
          seenPairs.add(sig);
          reciprocalPairs.push({ from: lo, to: hi });
        }
      }
    }
  }

  const nodeList: DsaGraphNode[] = Array.from(graphNodes)
    .sort()
    .map((id) => ({
      id,
      inDegree: inDeg.get(id) ?? 0,
      outDegree: outDeg.get(id) ?? 0,
      totalSent: sentSum.get(id) ?? 0,
      totalReceived: recvSum.get(id) ?? 0,
    }));

  const headSlice = orderedTxns.slice(0, 12);

  return {
    executionMode: 'TS_FALLBACK',
    engine: 'FraudShield All-DSA Engine (TS Mirror — compile C++17 binary for native)',
    databaseLinkedList: {
      size: db.size,
      headId: db.head ? db.head.nodeId : 'NULL',
      tailId: db.tail ? db.tail.nodeId : 'NULL',
      sorted: sortDb,
      nodes: db.toNodes(40),
    },
    bst: {
      nodes: bst.count,
      height: bst.height(),
      rootKey: bst.root ? bst.root.key : '',
      treeNodes: bst.exportLevelOrder(),
    },
    queue: {
      size: queueItems.length,
      items: queueItems,
    },
    stack: {
      size: stackItems.length,
      items: stackItems,
    },
    maxHeap: {
      size: heapRaw.length,
      nodes: maxHeapNodes,
    },
    hashTable: {
      bucketCount: BUCKETS,
      size: hashSize,
      collisions,
      loadFactor: Number((hashSize / BUCKETS).toFixed(2)),
      buckets: buckets.map((chain, index) => ({ index, chain })),
    },
    graph: {
      nodes: graphNodes.size,
      edges: edgeList.length,
      nodeList,
      edgeList,
      reciprocalPairs,
    },
    linkedList: {
      size: orderedTxns.length,
      headItems: headSlice.map((t, idx) => ({
        nodeId: `TX${idx + 1}`,
        nextNodeId: idx + 1 < headSlice.length ? `TX${idx + 2}` : 'NULL',
        id: t.id,
        sender: t.sender,
        receiver: t.receiver,
        amount: Math.round(t.amount),
        status: t.status,
      })),
    },
  };
}

export function buildFallbackDsaSearch(
  query: string,
  data: {
    accounts: Account[];
    transactions: Transaction[];
  }
): DsaSearchResult {
  const bst = new FallbackBst();
  for (const a of data.accounts) {
    bst.insert(a.accountNumber, a.holderName, Math.round(a.balance));
  }
  const res = bst.search(query);

  const nodes = new Set<string>();
  const adj = new Map<string, string[]>();
  for (const t of data.transactions) {
    nodes.add(t.sender);
    nodes.add(t.receiver);
    if (!adj.has(t.sender)) adj.set(t.sender, []);
    adj.get(t.sender)!.push(t.receiver);
  }

  const reachableAccounts: string[] = [];
  if (nodes.has(query)) {
    const visited = new Set<string>([query]);
    const q: string[] = [query];
    while (q.length > 0) {
      const cur = q.shift()!;
      reachableAccounts.push(cur);
      for (const next of adj.get(cur) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          q.push(next);
        }
      }
    }
  }

  return {
    executionMode: 'TS_FALLBACK',
    engine: 'BST + Graph BFS (TS Mirror — compile C++17 binary for native)',
    query,
    found: res.found,
    comparisons: res.comparisons,
    bstSize: bst.count,
    bstHeight: bst.height(),
    key: res.key,
    label: res.label,
    value: res.value,
    visitedPath: res.visitedPath,
    reachableAccounts,
  };
}

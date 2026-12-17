import { describe, expect, it } from "vitest";
import type { FlatNode, MindMapTree, TreeNode } from "../types";
import { flatNodesToTree, TreeIntegrityError } from "../tree/fromFlat";
import { layoutExpansion, layoutTree } from "../tree/layout";
import { treeToFlatNodes } from "../tree/toFlat";

const sampleTree: MindMapTree = {
  root: {
    id: "root",
    label: "Topik",
    description: "Deskripsi root",
    children: [
      {
        id: "a",
        label: "Cabang A",
        description: "",
        children: [
          { id: "a1", label: "Daun A1", description: "Catatan", children: [] },
          { id: "a2", label: "Daun A2", description: "", children: [] },
        ],
      },
      { id: "b", label: "Cabang B", description: "", children: [] },
    ],
  },
};

function row(
  node_id: string,
  parent_id: string | null,
  order_index: number,
): Pick<FlatNode, "node_id" | "parent_id" | "label" | "description" | "order_index"> {
  return { node_id, parent_id, label: node_id, description: "", order_index };
}

describe("treeToFlatNodes dan flatNodesToTree", () => {
  it("round-trip mempertahankan pohon dan urutan saudara", () => {
    const flat = treeToFlatNodes(sampleTree);
    expect(flat.map((node) => node.node_id)).toEqual(["root", "a", "a1", "a2", "b"]);
    expect(flatNodesToTree(flat)).toEqual(sampleTree);
  });

  it("menghasilkan jenis node, parent, dan order_index yang tepat", () => {
    const flat = treeToFlatNodes(sampleTree);
    expect(flat.map(({ node_id, parent_id, node_type, order_index }) => ({
      node_id,
      parent_id,
      node_type,
      order_index,
    }))).toEqual([
      { node_id: "root", parent_id: null, node_type: "root", order_index: 0 },
      { node_id: "a", parent_id: "root", node_type: "branch", order_index: 0 },
      { node_id: "a1", parent_id: "a", node_type: "leaf", order_index: 0 },
      { node_id: "a2", parent_id: "a", node_type: "leaf", order_index: 1 },
      { node_id: "b", parent_id: "root", node_type: "leaf", order_index: 1 },
    ]);
  });

  it("memakai posisi yang disediakan", () => {
    const positions = new Map([["root", { x: 10, y: 20 }]]);
    const flat = treeToFlatNodes(sampleTree, positions);
    expect(flat[0].position_x).toBe(10);
    expect(flat[0].position_y).toBe(20);
  });

  it("menolak dua root", () => {
    expect(() => flatNodesToTree([
      row("r1", null, 0), row("r2", null, 1),
    ])).toThrowError(new TreeIntegrityError("BR-02: harus ada tepat satu root; ditemukan 2."));
  });

  it("menolak parent yang tidak ada", () => {
    expect(() => flatNodesToTree([
      row("root", null, 0), row("child", "missing", 0),
    ])).toThrow(/BR-04: parent_id/);
  });

  it("menolak siklus walau ada satu root terpisah", () => {
    expect(() => flatNodesToTree([
      row("root", null, 0), row("a", "b", 0), row("b", "a", 0),
    ])).toThrow(/BR-05: siklus/);
  });

  it("menyusun saudara berdasarkan order_index meski input acak", () => {
    const tree = flatNodesToTree([
      row("c", "root", 2),
      row("root", null, 0),
      row("a", "root", 0),
      row("b", "root", 1),
    ]);
    expect(tree.root.children.map((child) => child.id)).toEqual(["a", "b", "c"]);
  });

  it("menolak dua baris dengan ID sama", () => {
    expect(() => flatNodesToTree([
      row("root", null, 0), row("root", "root", 0),
    ])).toThrow(/BR-04: node_id kosong atau duplikat/);
  });
});

describe("layoutTree", () => {
  it("memberi posisi unik untuk setiap node", () => {
    const positions = [...layoutTree(sampleTree).values()].map(({ x, y }) => `${x},${y}`);
    expect(new Set(positions).size).toBe(positions.length);
  });

  it("menempatkan setiap induk di tengah vertikal anak-anaknya", () => {
    const positions = layoutTree(sampleTree);
    const parent = positions.get("a");
    const first = positions.get("a1");
    const last = positions.get("a2");
    expect(parent?.y).toBe(((first?.y ?? 0) + (last?.y ?? 0)) / 2);
    expect(positions.get("root")?.x).toBe(0);
  });

  it("memberi hasil deterministik untuk input sama", () => {
    expect([...layoutTree(sampleTree)]).toEqual([...layoutTree(sampleTree)]);
  });

  it("menghormati jarak custom", () => {
    const positions = layoutTree(sampleTree, { horizontalSpacing: 300, leafVerticalSpacing: 100 });
    expect(positions.get("a")?.x).toBe(300);
    expect(positions.get("a1")?.y).toBe(0);
    expect(positions.get("a2")?.y).toBe(100);
  });

  it("menghitung pohon 50 node di bawah 50 ms", () => {
    const root: TreeNode = {
      id: "root",
      label: "root",
      description: "",
      children: Array.from({ length: 49 }, (_, index) => ({
        id: `n${index}`,
        label: `node ${index}`,
        description: "",
        children: [],
      })),
    };
    const start = performance.now();
    const positions = layoutTree({ root });
    expect(positions.size).toBe(50);
    expect(performance.now() - start).toBeLessThan(50);
  });
});

describe("layoutExpansion", () => {
  it("meletakkan saran di kanan parent dan sekitar parent saat belum ada anak", () => {
    expect(layoutExpansion({ x: 0, y: 0 }, [], 3)).toEqual([
      { x: 280, y: -90 },
      { x: 280, y: 0 },
      { x: 280, y: 90 },
    ]);
  });

  it("meletakkan saran di bawah anak terakhir dan tidak menimpa posisi existing", () => {
    const result = layoutExpansion(
      { x: 0, y: 0 },
      [{ x: 280, y: 10 }, { x: 280, y: 100 }],
      2,
    );
    expect(result).toEqual([{ x: 280, y: 190 }, { x: 280, y: 280 }]);
  });

  it("memastikan posisi saran baru unik", () => {
    const result = layoutExpansion({ x: 0, y: 0 }, [{ x: 280, y: -90 }], 4);
    expect(new Set(result.map(({ x, y }) => `${x},${y}`)).size).toBe(4);
  });

  it("mendukung nol saran dan menolak jumlah negatif", () => {
    expect(layoutExpansion({ x: 1, y: 2 }, [], 0)).toEqual([]);
    expect(() => layoutExpansion({ x: 1, y: 2 }, [], -1)).toThrow(RangeError);
  });
});

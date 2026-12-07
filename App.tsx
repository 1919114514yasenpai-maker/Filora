// Filora — 試作版 Web ファイルアプリ
// React Native + Expo (Web)。iPad / iPhone の Safari で開いてすぐ使える形。
// 仕様: エクスプローラー風UI(左フォルダツリー / 右ファイル一覧)、表示切替、検索、
// 並べ替え、パンくず、PDF・写真・動画のプレビュー、ファイル選択からの取り込み。
// Google Drive 連携・iCloud の本格連携・iOSネイティブ化は後のフェーズ。

import { useMemo, useRef, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { createElement } from 'react';

type FileKind = 'folder' | 'image' | 'pdf' | 'video' | 'doc' | 'sheet' | 'other';

type Item = {
  id: string;
  name: string;
  kind: FileKind;
  parentId: string | null;
  size: number; // バイト。フォルダは 0
  modified: string; // YYYY-MM-DD
  uri?: string; // プレビュー用の URL (サンプルは公開URL、取り込み分は blob URL)
};

const INITIAL_ITEMS: Item[] = [];

const KIND_ICON: Record<FileKind, string> = {
  folder: '📁',
  image: '🖼️',
  pdf: '📕',
  video: '🎬',
  doc: '📝',
  sheet: '📊',
  other: '📄',
};

function formatSize(bytes: number): string {
  if (bytes === 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function kindFromName(name: string, mime = ''): FileKind {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic'].includes(ext) || mime.startsWith('image/')) return 'image';
  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (['mp4', 'mov', 'm4v', 'webm'].includes(ext) || mime.startsWith('video/')) return 'video';
  if (['doc', 'docx'].includes(ext)) return 'doc';
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'sheet';
  return 'other';
}

type SortKey = 'name' | 'modified' | 'size';
const SORT_LABEL: Record<SortKey, string> = {
  name: '名前',
  modified: '更新日',
  size: 'サイズ',
};

export default function App() {
  const [items, setItems] = useState<Item[]>(INITIAL_ITEMS);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [preview, setPreview] = useState<Item | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [renameError, setRenameError] = useState('');
  const [newFolderCount, setNewFolderCount] = useState(1);
  const fileInputRef = useRef<any>(null);

  const folders = useMemo(() => items.filter((i) => i.kind === 'folder'), [items]);

  const breadcrumbs = useMemo(() => {
    const trail: Item[] = [];
    let id = currentFolderId;
    while (id) {
      const folder = items.find((i) => i.id === id);
      if (!folder) break;
      trail.unshift(folder);
      id = folder.parentId;
    }
    return trail;
  }, [items, currentFolderId]);

  const visibleItems = useMemo(() => {
    let list: Item[];
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = items.filter((i) => i.kind !== 'folder' && i.name.toLowerCase().includes(q));
    } else {
      list = items.filter((i) => i.parentId === currentFolderId);
    }
    const foldersFirst = [...list].sort((a, b) => {
      if (a.kind === 'folder' && b.kind !== 'folder') return -1;
      if (a.kind !== 'folder' && b.kind === 'folder') return 1;
      let cmp = 0;
      if (sortKey === 'name') cmp = a.name.localeCompare(b.name, 'ja');
      else if (sortKey === 'modified') cmp = a.modified.localeCompare(b.modified);
      else cmp = a.size - b.size;
      return sortAsc ? cmp : -cmp;
    });
    return foldersFirst;
  }, [items, currentFolderId, query, sortKey, sortAsc]);

  const openItem = (item: Item) => {
    if (item.kind === 'folder') {
      setCurrentFolderId(item.id);
      setQuery('');
    } else {
      setPreview(item);
    }
  };

  const addFiles = (fileList: any) => {
    if (!fileList || fileList.length === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const added: Item[] = Array.from(fileList as any[]).map((f: any, i: number) => ({
      id: `picked-${Date.now()}-${i}`,
      name: f.name as string,
      kind: kindFromName(f.name, f.type ?? ''),
      parentId: currentFolderId,
      size: f.size as number,
      modified: today,
      uri: URL.createObjectURL(f),
    }));
    setItems((prev) => [...prev, ...added]);
  };

  const addFolder = () => {
    const name = `新しいフォルダ ${newFolderCount}`;
    setNewFolderCount((n) => n + 1);
    setItems((prev) => [
      ...prev,
      {
        id: `folder-${Date.now()}`,
        name,
        kind: 'folder',
        parentId: currentFolderId,
        size: 0,
        modified: new Date().toISOString().slice(0, 10),
      },
    ]);
  };

  const startRename = (item: Item) => {
    setRenamingId(item.id);
    setRenameText(item.name);
    setRenameError('');
  };

  const cancelRename = () => {
    setRenamingId(null);
    setRenameText('');
    setRenameError('');
  };

  const commitRename = () => {
    if (!renamingId) return;
    const name = renameText.trim();
    if (!name) {
      setRenameError('名前を入力してください。');
      return;
    }
    const target = items.find((i) => i.id === renamingId);
    if (!target) {
      cancelRename();
      return;
    }
    const duplicate = items.some(
      (i) => i.id !== renamingId && i.parentId === target.parentId && i.name === name,
    );
    if (duplicate) {
      setRenameError('同じフォルダに同じ名前のものがすでにあります。');
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    setItems((prev) =>
      prev.map((i) => (i.id === renamingId ? { ...i, name, modified: today } : i)),
    );
    cancelRename();
  };

  const renderTree = (parentId: string | null, depth: number) => {
    return folders
      .filter((f) => f.parentId === parentId)
      .map((f) => (
        <View key={f.id}>
          <Pressable
            onPress={() => {
              setCurrentFolderId(f.id);
              setQuery('');
            }}
            style={[
              styles.treeRow,
              { paddingLeft: 12 + depth * 16 },
              currentFolderId === f.id && styles.treeRowActive,
            ]}
          >
            <Text style={styles.treeText}>
              {KIND_ICON.folder} {f.name}
            </Text>
          </Pressable>
          {renderTree(f.id, depth + 1)}
        </View>
      ));
  };

  const officeViewerUrl = (uri?: string) =>
    uri ? `https://view.officeapps.live.com/op/view.aspx?src=${encodeURIComponent(uri)}` : '';

  const renderPreviewBody = (item: Item) => {
    if (item.kind === 'image' && item.uri) {
      return <Image source={{ uri: item.uri }} style={styles.previewMedia} resizeMode="contain" />;
    }
    if (item.kind === 'video' && item.uri && Platform.OS === 'web') {
      return createElement('video', {
        src: item.uri,
        controls: true,
        style: { width: '100%', maxHeight: 420, backgroundColor: '#000' },
      }) as any;
    }
    if (item.kind === 'pdf' && item.uri && Platform.OS === 'web') {
      return createElement('iframe', {
        src: item.uri,
        style: { width: '100%', height: 420, borderWidth: 0 },
        title: item.name,
      }) as any;
    }
    if ((item.kind === 'doc' || item.kind === 'sheet') && item.uri) {
      // Office online viewer only works with a publicly reachable URL.
      // A local file (blob: URL) is private to this browser, so it cannot
      // be previewed this way — offer a download instead.
      if (item.uri.startsWith('http://') || item.uri.startsWith('https://')) {
        return (
          <View style={styles.previewNote}>
            <Text style={styles.previewNoteText}>
              Word / Excel は Microsoft のオンライン表示で開きます。
            </Text>
            <Pressable
              onPress={() => {
                if (Platform.OS === 'web') window.open(officeViewerUrl(item.uri), '_blank');
              }}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>オンライン表示で開く</Text>
            </Pressable>
          </View>
        );
      }
      return (
        <View style={styles.previewNote}>
          <Text style={styles.previewNoteText}>
            Word / Excel のローカルファイルは、ブラウザーではそのままプレビューできません。
            {'\n'}オンライン表示には公開URLが必要なため、取り込んだファイルはダウンロードして開いてください。
            {'\n'}Microsoft 365 連携は Phase 2 での対応予定です。
          </Text>
        </View>
      );
    }
    return (
      <View style={styles.previewNote}>
        <Text style={styles.previewNoteText}>
          このファイルはこの試作版では中身を表示できません。
          {'\n'}写真・PDF・動画はプレビューできます。Word / Excel は公開URLのものならオンライン表示で開けます。
        </Text>
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <StatusBar style="auto" />
      {/* ヘッダー */}
      <View style={styles.header}>
        <Text style={styles.title}>🌸 Filora</Text>
        <TextInput
          style={styles.search}
          placeholder="ファイルを検索…"
          value={query}
          onChangeText={setQuery}
          clearButtonMode="while-editing"
        />
        <View style={styles.headerButtons}>
          <Pressable
            onPress={() => {
              const order: SortKey[] = ['name', 'modified', 'size'];
              const next = order[(order.indexOf(sortKey) + 1) % order.length];
              if (next === sortKey) setSortAsc((v) => !v);
              else setSortKey(next);
            }}
            style={styles.chip}
          >
            <Text style={styles.chipText}>
              並べ替え: {SORT_LABEL[sortKey]} {sortAsc ? '↑' : '↓'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setViewMode(viewMode === 'list' ? 'grid' : 'list')}
            style={styles.chip}
          >
            <Text style={styles.chipText}>{viewMode === 'list' ? '▦ グリッド' : '☰ リスト'}</Text>
          </Pressable>
        </View>
      </View>

      {/* パンくず */}
      <View style={styles.breadcrumb}>
        <Pressable onPress={() => { setCurrentFolderId(null); setQuery(''); }}>
          <Text style={styles.crumb}>🏠 すべて</Text>
        </Pressable>
        {breadcrumbs.map((b) => (
          <Pressable key={b.id} onPress={() => { setCurrentFolderId(b.id); setQuery(''); }}>
            <Text style={styles.crumb}> / {b.name}</Text>
          </Pressable>
        ))}
        {query.trim() ? <Text style={styles.crumb}> / 「{query.trim()}」の検索結果</Text> : null}
      </View>

      <View style={styles.body}>
        {/* 左: フォルダツリー */}
        <View style={styles.sidebar}>
          <ScrollView>
            <Pressable
              onPress={() => { setCurrentFolderId(null); setQuery(''); }}
              style={[styles.treeRow, currentFolderId === null && styles.treeRowActive]}
            >
              <Text style={styles.treeText}>🏠 すべて</Text>
            </Pressable>
            {renderTree(null, 0)}
          </ScrollView>
          <View style={styles.sidebarActions}>
            <Pressable onPress={addFolder} style={styles.sideButton}>
              <Text style={styles.sideButtonText}>＋ フォルダ作成</Text>
            </Pressable>
            <Pressable
              onPress={() => fileInputRef.current?.click?.()}
              style={styles.sideButton}
            >
              <Text style={styles.sideButtonText}>＋ ファイルを追加</Text>
            </Pressable>
          </View>
        </View>

        {/* 右: ファイル一覧 */}
        <ScrollView style={styles.main} contentContainerStyle={styles.mainContent}>
          {visibleItems.length === 0 ? (
            <Text style={styles.emptyText}>
              {query.trim() ? '見つかりませんでした。' : 'このフォルダは空です。「ファイルを追加」から取り込めます。'}
            </Text>
          ) : viewMode === 'list' ? (
            <View>
              <View style={styles.listHeader}>
                <Text style={[styles.colName, styles.listHeaderText]}>名前</Text>
                <Text style={[styles.colSize, styles.listHeaderText]}>サイズ</Text>
                <Text style={[styles.colDate, styles.listHeaderText]}>更新日</Text>
              </View>
              {visibleItems.map((item) =>
                renamingId === item.id ? (
                  <View key={item.id} style={styles.renameRow}>
                    <View style={styles.renameInputRow}>
                      <TextInput
                        style={styles.renameInput}
                        value={renameText}
                        onChangeText={(v) => {
                          setRenameText(v);
                          setRenameError('');
                        }}
                        onSubmitEditing={commitRename}
                        autoFocus
                        selectTextOnFocus
                      />
                      <Pressable onPress={commitRename} style={styles.saveButton}>
                        <Text style={styles.saveButtonText}>保存</Text>
                      </Pressable>
                      <Pressable onPress={cancelRename} style={styles.cancelButton}>
                        <Text style={styles.cancelButtonText}>キャンセル</Text>
                      </Pressable>
                    </View>
                    {renameError ? <Text style={styles.renameError}>{renameError}</Text> : null}
                  </View>
                ) : (
                  <View key={item.id} style={styles.listRow}>
                    <Pressable onPress={() => openItem(item)} style={styles.listRowMain}>
                      <Text style={styles.colName} numberOfLines={1}>
                        {KIND_ICON[item.kind]} {item.name}
                      </Text>
                      <Text style={styles.colSize}>{formatSize(item.size)}</Text>
                      <Text style={styles.colDate}>{item.modified}</Text>
                    </Pressable>
                    <Pressable onPress={() => startRename(item)} style={styles.renameButton}>
                      <Text style={styles.renameButtonText}>✏️ 名前変更</Text>
                    </Pressable>
                  </View>
                ),
              )}
            </View>
          ) : (
            <View style={styles.grid}>
              {visibleItems.map((item) =>
                renamingId === item.id ? (
                  <View key={item.id} style={styles.gridCard}>
                    <TextInput
                      style={styles.renameInput}
                      value={renameText}
                      onChangeText={(v) => {
                        setRenameText(v);
                        setRenameError('');
                      }}
                      onSubmitEditing={commitRename}
                      autoFocus
                      selectTextOnFocus
                    />
                    {renameError ? <Text style={styles.renameError}>{renameError}</Text> : null}
                    <View style={styles.renameInputRow}>
                      <Pressable onPress={commitRename} style={styles.saveButton}>
                        <Text style={styles.saveButtonText}>保存</Text>
                      </Pressable>
                      <Pressable onPress={cancelRename} style={styles.cancelButton}>
                        <Text style={styles.cancelButtonText}>キャンセル</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <View key={item.id} style={styles.gridCard}>
                    <Pressable onPress={() => openItem(item)}>
                      {item.kind === 'image' && item.uri ? (
                        <Image source={{ uri: item.uri }} style={styles.gridThumb} resizeMode="cover" />
                      ) : (
                        <Text style={styles.gridIcon}>{KIND_ICON[item.kind]}</Text>
                      )}
                      <Text style={styles.gridName} numberOfLines={2}>
                        {item.name}
                      </Text>
                      <Text style={styles.gridMeta}>
                        {formatSize(item.size)} ・ {item.modified}
                      </Text>
                    </Pressable>
                    <Pressable onPress={() => startRename(item)} style={styles.gridRenameButton}>
                      <Text style={styles.renameButtonText}>✏️ 名前変更</Text>
                    </Pressable>
                  </View>
                ),
              )}
            </View>
          )}
          <Text style={styles.footerNote}>
            Filora 試作版 — はじめは空です。「フォルダ作成」や「ファイルを追加」から、自分のファイルを入れて使えます。
            ファイルやフォルダの名前は「✏️ 名前変更」から変えられます。Google Drive 連携は次のフェーズで追加予定です。
          </Text>
        </ScrollView>
      </View>

      {/* Web 用の隠しファイル選択 */}
      {Platform.OS === 'web'
        ? (createElement('input', {
            ref: fileInputRef,
            type: 'file',
            multiple: true,
            style: { display: 'none' },
            onChange: (e: any) => {
              addFiles(e.target.files);
              e.target.value = '';
            },
          }) as any)
        : null}

      {/* プレビュー */}
      {preview ? (
        <View style={styles.modalOverlay}>
          <View style={styles.modal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle} numberOfLines={1}>
                {KIND_ICON[preview.kind]} {preview.name}
              </Text>
              <Pressable onPress={() => setPreview(null)} style={styles.closeButton}>
                <Text style={styles.closeButtonText}>✕ 閉じる</Text>
              </Pressable>
            </View>
            <Text style={styles.modalMeta}>
              {formatSize(preview.size)} ・ {preview.modified}
            </Text>
            {renderPreviewBody(preview)}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f7f5f2' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e5ddd6',
  },
  title: { fontSize: 22, fontWeight: '700', color: '#5b4a68' },
  search: {
    flex: 1,
    minWidth: 180,
    height: 36,
    paddingHorizontal: 12,
    backgroundColor: '#f7f5f2',
    borderWidth: 1,
    borderColor: '#e5ddd6',
    borderRadius: 18,
    fontSize: 14,
  },
  headerButtons: { flexDirection: 'row', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#efe7f5',
    borderRadius: 16,
  },
  chipText: { fontSize: 13, color: '#5b4a68' },
  breadcrumb: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#fbf9f7',
  },
  crumb: { fontSize: 13, color: '#5b4a68' },
  body: { flex: 1, flexDirection: 'row' },
  sidebar: {
    width: 220,
    backgroundColor: '#ffffff',
    borderRightWidth: 1,
    borderRightColor: '#e5ddd6',
  },
  treeRow: { paddingVertical: 9, paddingRight: 8 },
  treeRowActive: { backgroundColor: '#efe7f5' },
  treeText: { fontSize: 14, color: '#333333' },
  sidebarActions: { padding: 10, gap: 8, borderTopWidth: 1, borderTopColor: '#e5ddd6' },
  sideButton: {
    paddingVertical: 9,
    alignItems: 'center',
    backgroundColor: '#5b4a68',
    borderRadius: 8,
  },
  sideButtonText: { color: '#ffffff', fontSize: 13, fontWeight: '600' },
  main: { flex: 1 },
  mainContent: { padding: 16 },
  emptyText: { marginTop: 40, textAlign: 'center', color: '#888888', fontSize: 14 },
  listHeader: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e5ddd6',
  },
  listHeaderText: { fontWeight: '700', color: '#888888' },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#efe9e4',
  },
  listRowMain: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  renameButton: {
    marginLeft: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#efe7f5',
    borderRadius: 14,
  },
  renameButtonText: { fontSize: 12, color: '#5b4a68' },
  gridRenameButton: {
    marginTop: 8,
    paddingVertical: 6,
    alignItems: 'center',
    backgroundColor: '#efe7f5',
    borderRadius: 14,
  },
  renameRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#efe9e4' },
  renameInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  renameInput: {
    flex: 1,
    height: 36,
    paddingHorizontal: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#5b4a68',
    borderRadius: 8,
    fontSize: 14,
  },
  renameError: { marginTop: 6, fontSize: 12, color: '#b3261e' },
  saveButton: { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#5b4a68', borderRadius: 8 },
  saveButtonText: { color: '#ffffff', fontSize: 13, fontWeight: '600' },
  cancelButton: { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#f0ecea', borderRadius: 8 },
  cancelButtonText: { fontSize: 13, color: '#5b4a68' },
  colName: { flex: 1, fontSize: 14, color: '#333333', paddingRight: 8 },
  colSize: { width: 90, fontSize: 13, color: '#666666', textAlign: 'right' },
  colDate: { width: 110, fontSize: 13, color: '#666666', textAlign: 'right' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  gridCard: {
    width: 160,
    padding: 10,
    backgroundColor: '#ffffff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e5ddd6',
  },
  gridThumb: { width: '100%', height: 100, borderRadius: 6, marginBottom: 8 },
  gridIcon: { fontSize: 40, textAlign: 'center', marginBottom: 8 },
  gridName: { fontSize: 13, color: '#333333' },
  gridMeta: { fontSize: 11, color: '#888888', marginTop: 4 },
  footerNote: { marginTop: 24, fontSize: 12, color: '#999999', lineHeight: 18 },
  modalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modal: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  modalTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: '#333333' },
  closeButton: { paddingHorizontal: 12, paddingVertical: 7, backgroundColor: '#f0ecea', borderRadius: 16 },
  closeButtonText: { fontSize: 13, color: '#5b4a68' },
  modalMeta: { fontSize: 12, color: '#888888', marginVertical: 8 },
  previewMedia: { width: '100%', height: 420, backgroundColor: '#f7f5f2', borderRadius: 8 },
  previewNote: { paddingVertical: 24, alignItems: 'center', gap: 16 },
  previewNoteText: { fontSize: 14, color: '#666666', lineHeight: 22, textAlign: 'center' },
  primaryButton: { paddingHorizontal: 18, paddingVertical: 10, backgroundColor: '#5b4a68', borderRadius: 8 },
  primaryButtonText: { color: '#ffffff', fontSize: 14, fontWeight: '600' },
});

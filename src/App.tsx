import React, { useState, useEffect, useCallback, useRef } from 'react';
import ReactFlow, { 
  Background, 
  Controls, 
  applyEdgeChanges, 
  applyNodeChanges, 
  Node, 
  Edge, 
  Connection, 
  addEdge,
  MarkerType
} from 'reactflow';
import 'reactflow/dist/style.css';
import { Schema, Table, Field, Relationship, ChatMessage } from './types';
import TableNode from './components/TableNode';
import { Database, Plus, Send, Download, Sparkles, Trash2, HelpCircle, FileText, ChevronRight, ChevronLeft, X } from 'lucide-react';
import { generateSchemaFromPrompt, getExpertAdvice, parseSqlToSchema } from './services/ai';
import { generateSQL, generateCSV } from './lib/exporters';
import * as XLSX from 'xlsx';
import Markdown from 'react-markdown';
import { motion, AnimatePresence } from 'motion/react';

const nodeTypes = {
  tableNode: TableNode,
};

const initialSchema: Schema = {
  tables: [],
  relationships: [],
};

export default function App() {
  const [schema, setSchema] = useState<Schema>(initialSchema);
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    { role: 'model', content: "Hello! I'm your DBMS Expert Assistant. Tell me what kind of app you're building, and I'll help you design a perfect database schema." }
  ]);
  const [input, setInput] = useState('');
  const [sqlInput, setSqlInput] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<'chat' | 'tables' | 'export' | 'import'>('chat');
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);

  // Sync nodes/edges with schema
  useEffect(() => {
    const newNodes: Node[] = schema.tables.map(table => ({
      id: table.id,
      type: 'tableNode',
      position: table.position,
      data: table,
    }));

    const newEdges: Edge[] = schema.relationships.map(rel => ({
      id: rel.id,
      source: rel.sourceTableId,
      target: rel.targetTableId,
      sourceHandle: rel.sourceFieldId,
      targetHandle: rel.targetFieldId,
      label: rel.type,
      labelStyle: { fontSize: 10, fill: '#666' },
      markerEnd: { type: MarkerType.ArrowClosed, color: '#18181b' },
      style: { stroke: '#18181b', strokeWidth: 2 },
    }));

    setNodes(newNodes);
    setEdges(newEdges);
  }, [schema]);

  const onNodesChange = useCallback(
    (changes: any) => setNodes((nds) => applyNodeChanges(changes, nds)),
    []
  );

  const onEdgesChange = useCallback(
    (changes: any) => setEdges((eds) => applyEdgeChanges(changes, eds)),
    []
  );

  const onConnect = useCallback(
    (params: Connection) => {
      if (!params.source || !params.target || !params.sourceHandle || !params.targetHandle) return;
      
      const newRel: Relationship = {
        id: `rel-${Date.now()}`,
        sourceTableId: params.source,
        sourceFieldId: params.sourceHandle,
        targetTableId: params.target,
        targetFieldId: params.targetHandle,
        type: 'one-to-many',
      };

      setSchema(prev => ({
        ...prev,
        relationships: [...prev.relationships, newRel]
      }));
    },
    []
  );

  const handleSendMessage = async () => {
    if (!input.trim()) return;

    const userMsg: ChatMessage = { role: 'user', content: input };
    setChatMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsAiLoading(true);

    try {
      if (input.toLowerCase().includes('generate') || input.toLowerCase().includes('design')) {
        const aiSchema = await generateSchemaFromPrompt(input);
        
        if (aiSchema.tables) {
          const newTables: Table[] = aiSchema.tables.map((t: any, i: number) => ({
            id: `table-${Date.now()}-${i}`,
            name: t.name,
            description: t.description,
            position: { x: 100 + (i * 250), y: 100 + (i * 50) },
            fields: t.fields.map((f: any, fi: number) => ({
              id: `field-${Date.now()}-${i}-${fi}`,
              ...f
            }))
          }));

          const newRels: Relationship[] = (aiSchema.relationships || []).map((r: any, i: number) => {
            const sourceTable = newTables.find(t => t.name === r.sourceTable);
            const targetTable = newTables.find(t => t.name === r.targetTable);
            const sourceField = sourceTable?.fields.find(f => f.name === r.sourceField);
            const targetField = targetTable?.fields.find(f => f.name === r.targetField);

            if (sourceTable && targetTable && sourceField && targetField) {
              return {
                id: `rel-ai-${Date.now()}-${i}`,
                sourceTableId: sourceTable.id,
                sourceFieldId: sourceField.id,
                targetTableId: targetTable.id,
                targetFieldId: targetField.id,
                type: r.type
              };
            }
            return null;
          }).filter(Boolean) as Relationship[];

          setSchema({ tables: newTables, relationships: newRels });
          setChatMessages(prev => [...prev, { role: 'model', content: "I've generated a schema based on your request. You can see it on the canvas!" }]);
        }
      } else {
        const advice = await getExpertAdvice(schema, input);
        setChatMessages(prev => [...prev, { role: 'model', content: advice }]);
      }
    } catch (error) {
      setChatMessages(prev => [...prev, { role: 'model', content: "Sorry, I encountered an error while processing your request." }]);
    } finally {
      setIsAiLoading(false);
    }
  };

  const addTable = () => {
    const newTable: Table = {
      id: `table-${Date.now()}`,
      name: 'NewTable',
      fields: [
        { id: `field-${Date.now()}-1`, name: 'id', type: 'INT', isPrimaryKey: true, isForeignKey: false, isNullable: false, isUnique: true }
      ],
      position: { x: 250, y: 250 },
    };
    setSchema(prev => ({ ...prev, tables: [...prev.tables, newTable] }));
  };

  const deleteTable = (id: string) => {
    setSchema(prev => ({
      tables: prev.tables.filter(t => t.id !== id),
      relationships: prev.relationships.filter(r => r.sourceTableId !== id && r.targetTableId !== id)
    }));
    if (selectedTable?.id === id) setSelectedTable(null);
  };

  const exportSQL = (dialect: 'PostgreSQL' | 'MySQL' | 'SQLite') => {
    const sql = generateSQL(schema, dialect);
    const blob = new Blob([sql], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `schema-${dialect.toLowerCase()}.sql`;
    a.click();
  };

  const exportExcel = () => {
    const data = schema.tables.flatMap(t => t.fields.map(f => ({
      Table: t.name,
      Field: f.name,
      Type: f.type,
      PK: f.isPrimaryKey,
      Nullable: f.isNullable,
      Unique: f.isUnique,
      Comment: f.comment || ''
    })));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Schema");
    XLSX.writeFile(wb, "database-schema.xlsx");
  };

  const handleImportSql = async (sql: string) => {
    if (!sql.trim()) return;
    setIsAiLoading(true);
    try {
      const aiSchema = await parseSqlToSchema(sql);
      if (aiSchema.tables) {
        const newTables: Table[] = aiSchema.tables.map((t: any, i: number) => ({
          id: `table-${Date.now()}-${i}`,
          name: t.name,
          description: t.description,
          position: { x: 100 + (i * 250), y: 100 + (i * 50) },
          fields: t.fields.map((f: any, fi: number) => ({
            id: `field-${Date.now()}-${i}-${fi}`,
            ...f
          }))
        }));

        const newRels: Relationship[] = (aiSchema.relationships || []).map((r: any, i: number) => {
          const sourceTable = newTables.find(t => t.name === r.sourceTable);
          const targetTable = newTables.find(t => t.name === r.targetTable);
          const sourceField = sourceTable?.fields.find(f => f.name === r.sourceField);
          const targetField = targetTable?.fields.find(f => f.name === r.targetField);

          if (sourceTable && targetTable && sourceField && targetField) {
            return {
              id: `rel-ai-${Date.now()}-${i}`,
              sourceTableId: sourceTable.id,
              sourceFieldId: sourceField.id,
              targetTableId: targetTable.id,
              targetFieldId: targetField.id,
              type: r.type
            };
          }
          return null;
        }).filter(Boolean) as Relationship[];

        setSchema({ tables: newTables, relationships: newRels });
        setChatMessages(prev => [...prev, { role: 'model', content: "SQL imported successfully! You can now modify the schema on the canvas." }]);
        setActiveTab('tables');
      }
    } catch (error) {
      setChatMessages(prev => [...prev, { role: 'model', content: "Failed to parse SQL. Please check your query." }]);
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      handleImportSql(content);
    };
    reader.readAsText(file);
  };

  const onNodeClick = useCallback((_: any, node: Node) => {
    setSelectedTable(node.data);
  }, []);

  const updateTable = (updatedTable: Table) => {
    setSchema(prev => ({
      ...prev,
      tables: prev.tables.map(t => t.id === updatedTable.id ? updatedTable : t)
    }));
    setSelectedTable(updatedTable);
  };

  const addField = (tableId: string) => {
    const table = schema.tables.find(t => t.id === tableId);
    if (!table) return;

    const newField: Field = {
      id: `field-${Date.now()}`,
      name: `column_${table.fields.length + 1}`,
      type: 'VARCHAR',
      isPrimaryKey: false,
      isForeignKey: false,
      isNullable: true,
      isUnique: false
    };

    updateTable({
      ...table,
      fields: [...table.fields, newField]
    });
  };

  const removeField = (tableId: string, fieldId: string) => {
    const table = schema.tables.find(t => t.id === tableId);
    if (!table) return;

    updateTable({
      ...table,
      fields: table.fields.filter(f => f.id !== fieldId)
    });
  };

  const generateDocs = async () => {
    setIsAiLoading(true);
    setActiveTab('chat');
    const prompt = "Generate a comprehensive documentation for this database schema, explaining each table's purpose and the relationships between them.";
    const docs = await getExpertAdvice(schema, prompt);
    setChatMessages(prev => [...prev, { role: 'model', content: docs }]);
    setIsAiLoading(false);
  };

  return (
    <div className="flex h-screen w-screen bg-zinc-100 overflow-hidden text-zinc-900 font-sans">
      {/* Sidebar */}
      <motion.div 
        initial={false}
        animate={{ width: sidebarOpen ? 400 : 0 }}
        className="bg-white border-r border-zinc-300 flex flex-col relative overflow-hidden shadow-xl z-20"
      >
        <div className="p-4 border-b border-zinc-200 flex items-center justify-between bg-zinc-900 text-white shadow-md">
          <div className="flex items-center gap-3">
            <div className="bg-orange-500 p-1.5 rounded-lg shadow-inner">
              <Database size={20} className="text-white" />
            </div>
            <div>
              <h1 className="font-black text-sm uppercase tracking-tighter leading-none">SchemaCraft</h1>
              <span className="text-[9px] text-orange-400 font-bold uppercase tracking-widest">AI Engine v1.0</span>
            </div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="hover:bg-zinc-800 p-1.5 rounded-full transition-colors">
            <ChevronLeft size={18} />
          </button>
        </div>

        <div className="flex p-1 bg-zinc-100 m-3 rounded-xl border border-zinc-200">
          {[
            { id: 'chat', label: 'AI Expert', icon: Sparkles },
            { id: 'tables', label: 'Tables', icon: Database },
            { id: 'import', label: 'Import', icon: Plus },
            { id: 'export', label: 'Export', icon: Download },
          ].map((tab) => (
            <button 
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex-1 flex flex-col items-center py-2 rounded-lg transition-all ${activeTab === tab.id ? 'bg-white text-orange-600 shadow-sm border border-zinc-200' : 'text-zinc-400 hover:text-zinc-600'}`}
            >
              <tab.icon size={14} className="mb-1" />
              <span className="text-[9px] font-black uppercase tracking-widest">{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {activeTab === 'chat' && (
            <div className="flex flex-col h-full">
              <div className="flex-1 space-y-4 mb-4">
                {chatMessages.map((msg, i) => (
                  <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] p-3 rounded-lg text-sm ${msg.role === 'user' ? 'bg-zinc-900 text-white shadow-lg' : 'bg-zinc-100 border border-zinc-200 text-zinc-800'}`}>
                      <div className="prose prose-sm prose-zinc max-w-none">
                        <Markdown>{msg.content}</Markdown>
                      </div>
                    </div>
                  </div>
                ))}
                {isAiLoading && (
                  <div className="flex justify-start">
                    <div className="bg-zinc-100 border border-zinc-200 p-3 rounded-lg flex items-center gap-2">
                      <div className="w-2 h-2 bg-orange-500 rounded-full animate-bounce" />
                      <div className="w-2 h-2 bg-orange-500 rounded-full animate-bounce [animation-delay:0.2s]" />
                      <div className="w-2 h-2 bg-orange-500 rounded-full animate-bounce [animation-delay:0.4s]" />
                    </div>
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                <input 
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                  placeholder="Ask for schema design or advice..."
                  className="flex-1 bg-zinc-50 border border-zinc-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <button 
                  onClick={handleSendMessage}
                  disabled={isAiLoading}
                  className="bg-zinc-900 text-white p-2 rounded-lg hover:bg-zinc-800 disabled:opacity-50 transition-all"
                >
                  <Send size={18} />
                </button>
              </div>
            </div>
          )}

          {activeTab === 'tables' && (
            <div className="space-y-4">
              <button 
                onClick={addTable}
                className="w-full flex items-center justify-center gap-2 py-3 border-2 border-dashed border-zinc-300 rounded-xl text-zinc-500 hover:border-orange-500 hover:text-orange-600 transition-all font-bold uppercase text-xs tracking-widest"
              >
                <Plus size={16} /> Add Table
              </button>
              <div className="space-y-2">
                {schema.tables.map(table => (
                  <div 
                    key={table.id} 
                    onClick={() => setSelectedTable(table)}
                    className={`group cursor-pointer border p-3 rounded-lg transition-all ${selectedTable?.id === table.id ? 'border-zinc-900 bg-zinc-50' : 'bg-white border-zinc-200 hover:border-zinc-400'}`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Database size={14} className={selectedTable?.id === table.id ? 'text-orange-500' : 'text-zinc-400'} />
                        <span className="font-bold text-sm">{table.name}</span>
                      </div>
                      <button 
                        onClick={(e) => { e.stopPropagation(); deleteTable(table.id); }} 
                        className="text-zinc-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div className="text-[10px] text-zinc-400 uppercase tracking-widest">
                      {table.fields.length} Fields
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'export' && (
            <div className="space-y-6">
              <button 
                onClick={generateDocs}
                className="w-full flex items-center justify-center gap-2 py-3 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-all font-bold uppercase text-xs tracking-widest shadow-lg"
              >
                <Sparkles size={16} /> Generate AI Docs
              </button>

              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-400">SQL Dialects</h3>
                <div className="grid grid-cols-1 gap-2">
                  <button onClick={() => exportSQL('PostgreSQL')} className="flex items-center justify-between p-3 bg-zinc-50 border border-zinc-200 rounded-lg hover:bg-zinc-900 hover:text-white transition-all group">
                    <span className="text-sm font-medium">PostgreSQL</span>
                    <Download size={16} className="text-zinc-400 group-hover:text-orange-400" />
                  </button>
                  <button onClick={() => exportSQL('MySQL')} className="flex items-center justify-between p-3 bg-zinc-50 border border-zinc-200 rounded-lg hover:bg-zinc-900 hover:text-white transition-all group">
                    <span className="text-sm font-medium">MySQL</span>
                    <Download size={16} className="text-zinc-400 group-hover:text-orange-400" />
                  </button>
                  <button onClick={() => exportSQL('SQLite')} className="flex items-center justify-between p-3 bg-zinc-50 border border-zinc-200 rounded-lg hover:bg-zinc-900 hover:text-white transition-all group">
                    <span className="text-sm font-medium">SQLite</span>
                    <Download size={16} className="text-zinc-400 group-hover:text-orange-400" />
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-400">Data Formats</h3>
                <div className="grid grid-cols-1 gap-2">
                  <button onClick={exportExcel} className="flex items-center justify-between p-3 bg-zinc-50 border border-zinc-200 rounded-lg hover:bg-zinc-900 hover:text-white transition-all group">
                    <span className="text-sm font-medium">Excel (.xlsx)</span>
                    <FileText size={16} className="text-zinc-400 group-hover:text-green-400" />
                  </button>
                  <button onClick={() => {
                    const csv = generateCSV(schema);
                    const blob = new Blob([csv], { type: 'text/csv' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'schema.csv';
                    a.click();
                  }} className="flex items-center justify-between p-3 bg-zinc-50 border border-zinc-200 rounded-lg hover:bg-zinc-900 hover:text-white transition-all group">
                    <span className="text-sm font-medium">CSV</span>
                    <FileText size={16} className="text-zinc-400 group-hover:text-blue-400" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'import' && (
            <div className="space-y-6">
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-400">Import from File</h3>
                <div className="p-6 border-2 border-dashed border-zinc-200 rounded-xl bg-zinc-50 flex flex-col items-center gap-3 text-center">
                  <FileText className="text-zinc-300" size={32} />
                  <div className="space-y-1">
                    <p className="text-xs font-medium">Upload a .sql file</p>
                    <p className="text-[10px] text-zinc-400">DDL statements like CREATE TABLE</p>
                  </div>
                  <label className="bg-zinc-900 text-white px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-widest cursor-pointer hover:bg-zinc-800 transition-all">
                    Choose File
                    <input type="file" accept=".sql" onChange={handleFileUpload} className="hidden" />
                  </label>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-400">Import from Query</h3>
                <div className="space-y-2">
                  <textarea 
                    value={sqlInput}
                    onChange={(e) => setSqlInput(e.target.value)}
                    placeholder="Paste your SQL DDL here..."
                    className="w-full h-48 bg-zinc-50 border border-zinc-300 rounded-lg p-3 text-xs font-mono focus:ring-2 focus:ring-orange-500 outline-none resize-none"
                  />
                  <button 
                    onClick={() => handleImportSql(sqlInput)}
                    disabled={isAiLoading || !sqlInput.trim()}
                    className="w-full bg-zinc-900 text-white py-3 rounded-lg text-xs font-bold uppercase tracking-widest hover:bg-zinc-800 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
                  >
                    {isAiLoading ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <Plus size={16} />
                    )}
                    Import SQL
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </motion.div>

      {/* Main Canvas Area */}
      <div className="flex-1 relative flex flex-col">
        {!sidebarOpen && (
          <button 
            onClick={() => setSidebarOpen(true)}
            className="absolute top-4 left-4 z-10 bg-white border border-zinc-300 p-2 rounded-lg shadow-md hover:bg-zinc-50 transition-all"
          >
            <ChevronRight size={20} />
          </button>
        )}

        <div className="absolute top-6 right-6 z-10 flex gap-3">
          <button 
            onClick={addTable} 
            className="bg-white border-2 border-zinc-900 px-4 py-2 rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center gap-2"
          >
            <Plus size={18} className="text-orange-500" />
            <span className="text-xs font-black uppercase tracking-widest">New Table</span>
          </button>
          
          <button 
            onClick={() => setActiveTab('chat')} 
            className="bg-orange-500 border-2 border-zinc-900 px-4 py-2 rounded-xl shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] transition-all flex items-center gap-2 text-white"
          >
            <Sparkles size={18} />
            <span className="text-xs font-black uppercase tracking-widest">AI Assistant</span>
          </button>
        </div>

        <div className="flex-1">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={onNodeClick}
            nodeTypes={nodeTypes}
            fitView
          >
            <Background variant={'dots' as any} gap={20} size={1} />
            <Controls position="bottom-left" />
          </ReactFlow>
        </div>

        {/* Floating Help/Docs */}
        <div className="absolute bottom-4 right-4 z-10">
          <button className="bg-white border border-zinc-300 p-3 rounded-full shadow-lg hover:bg-zinc-50 transition-all text-zinc-600">
            <HelpCircle size={24} />
          </button>
        </div>
      </div>

      {/* Properties Panel */}
      <AnimatePresence>
        {selectedTable && (
          <motion.div 
            initial={{ x: 400 }}
            animate={{ x: 0 }}
            exit={{ x: 400 }}
            className="w-[400px] bg-white border-l-2 border-zinc-900 shadow-[-10px_0px_30px_rgba(0,0,0,0.1)] z-30 flex flex-col"
          >
            <div className="p-4 border-b-2 border-zinc-900 flex items-center justify-between bg-zinc-900 text-white shadow-md">
              <div className="flex items-center gap-3">
                <div className="bg-orange-500 p-1.5 rounded-lg">
                  <Database size={16} className="text-white" />
                </div>
                <h2 className="font-black uppercase tracking-tighter text-sm">Properties</h2>
              </div>
              <button onClick={() => setSelectedTable(null)} className="hover:bg-zinc-800 p-1.5 rounded-full transition-colors"><X size={18} /></button>
            </div>
            <div className="p-6 space-y-8 overflow-y-auto flex-1 custom-scrollbar">
              <div className="space-y-3">
                <label className="text-[10px] font-black uppercase text-zinc-400 tracking-widest flex items-center gap-2">
                  <div className="w-1 h-1 bg-orange-500 rounded-full" />
                  Table Name
                </label>
                <input 
                  value={selectedTable.name}
                  onChange={(e) => updateTable({ ...selectedTable, name: e.target.value })}
                  className="w-full bg-zinc-50 border-2 border-zinc-200 rounded-xl px-4 py-3 text-sm font-bold focus:border-orange-500 focus:ring-0 transition-all outline-none"
                />
              </div>

              <div className="space-y-3">
                <label className="text-[10px] font-black uppercase text-zinc-400 tracking-widest flex items-center gap-2">
                  <div className="w-1 h-1 bg-orange-500 rounded-full" />
                  Description
                </label>
                <textarea 
                  value={selectedTable.description || ''}
                  onChange={(e) => updateTable({ ...selectedTable, description: e.target.value })}
                  className="w-full bg-zinc-50 border-2 border-zinc-200 rounded-xl px-4 py-3 text-sm font-bold focus:border-orange-500 focus:ring-0 transition-all outline-none h-24 resize-none"
                  placeholder="What is this table for?"
                />
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-black uppercase text-zinc-400 tracking-widest flex items-center gap-2">
                    <div className="w-1 h-1 bg-orange-500 rounded-full" />
                    Fields
                  </label>
                  <button 
                    onClick={() => addField(selectedTable.id)}
                    className="text-[10px] font-bold uppercase text-orange-600 hover:text-orange-700 flex items-center gap-1"
                  >
                    <Plus size={12} /> Add Field
                  </button>
                </div>
                <div className="space-y-2">
                  {selectedTable.fields.map((field) => (
                    <div key={field.id} className="p-3 border border-zinc-200 rounded-lg bg-zinc-50 space-y-2 relative group">
                      <button 
                        onClick={() => removeField(selectedTable.id, field.id)}
                        className="absolute top-2 right-2 text-zinc-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <Trash2 size={12} />
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <input 
                          value={field.name}
                          onChange={(e) => {
                            const newFields = selectedTable.fields.map(f => f.id === field.id ? { ...f, name: e.target.value } : f);
                            updateTable({ ...selectedTable, fields: newFields });
                          }}
                          className="border border-zinc-300 rounded p-1 text-xs outline-none focus:ring-1 focus:ring-orange-500"
                        />
                        <select 
                          value={field.type}
                          onChange={(e) => {
                            const newFields = selectedTable.fields.map(f => f.id === field.id ? { ...f, type: e.target.value as any } : f);
                            updateTable({ ...selectedTable, fields: newFields });
                          }}
                          className="border border-zinc-300 rounded p-1 text-xs outline-none focus:ring-1 focus:ring-orange-500"
                        >
                          <option value="INT">INT</option>
                          <option value="VARCHAR">VARCHAR</option>
                          <option value="TEXT">TEXT</option>
                          <option value="BOOLEAN">BOOLEAN</option>
                          <option value="DATE">DATE</option>
                          <option value="TIMESTAMP">TIMESTAMP</option>
                          <option value="DECIMAL">DECIMAL</option>
                          <option value="UUID">UUID</option>
                          <option value="JSON">JSON</option>
                        </select>
                      </div>
                      <div className="flex gap-4">
                        <label className="flex items-center gap-1 text-[10px] font-medium text-zinc-600 cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={field.isPrimaryKey} 
                            onChange={(e) => {
                              const newFields = selectedTable.fields.map(f => f.id === field.id ? { ...f, isPrimaryKey: e.target.checked } : f);
                              updateTable({ ...selectedTable, fields: newFields });
                            }}
                            className="accent-orange-500"
                          /> PK
                        </label>
                        <label className="flex items-center gap-1 text-[10px] font-medium text-zinc-600 cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={!field.isNullable} 
                            onChange={(e) => {
                              const newFields = selectedTable.fields.map(f => f.id === field.id ? { ...f, isNullable: !e.target.checked } : f);
                              updateTable({ ...selectedTable, fields: newFields });
                            }}
                            className="accent-orange-500"
                          /> NN
                        </label>
                        <label className="flex items-center gap-1 text-[10px] font-medium text-zinc-600 cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={field.isUnique} 
                            onChange={(e) => {
                              const newFields = selectedTable.fields.map(f => f.id === field.id ? { ...f, isUnique: e.target.checked } : f);
                              updateTable({ ...selectedTable, fields: newFields });
                            }}
                            className="accent-orange-500"
                          /> UQ
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="p-4 border-t border-zinc-200 bg-zinc-50">
              <button 
                onClick={() => deleteTable(selectedTable.id)}
                className="w-full flex items-center justify-center gap-2 py-2 text-red-600 hover:bg-red-50 rounded-lg transition-all font-bold uppercase text-[10px] tracking-widest"
              >
                <Trash2 size={14} /> Delete Table
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}


import React, { memo } from 'react';
import { Handle, Position, NodeProps } from 'reactflow';
import { Table } from '../types';
import { Database, Key, Link as LinkIcon } from 'lucide-react';

const TableNode = ({ data, selected }: NodeProps<Table>) => {
  return (
    <div className={`bg-white border-2 rounded-2xl shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] min-w-[240px] overflow-hidden font-sans transition-all ${selected ? 'border-orange-500 ring-8 ring-orange-100 scale-[1.02]' : 'border-zinc-900'}`}>
      <div className={`p-4 flex items-center justify-between border-b-2 ${selected ? 'bg-orange-500 text-white border-orange-600' : 'bg-zinc-900 text-white border-zinc-900'}`}>
        <div className="flex items-center gap-3">
          <div className={`p-1.5 rounded-lg ${selected ? 'bg-white/20' : 'bg-orange-500'}`}>
            <Database size={18} className="text-white" />
          </div>
          <span className="font-black text-sm uppercase tracking-tighter truncate">{data.name}</span>
        </div>
        <div className={`w-2 h-2 rounded-full ${selected ? 'bg-white animate-pulse' : 'bg-orange-500'}`} />
      </div>
      
      <div className="p-1 bg-white">
        {data.fields.map((field) => (
          <div key={field.id} className="group flex items-center justify-between text-[11px] py-2.5 px-4 hover:bg-orange-50 transition-all relative border-b border-zinc-50 last:border-0">
            <Handle
              type="target"
              position={Position.Left}
              id={`${field.id}-left`}
              className="!w-3.5 !h-3.5 !bg-orange-500 !border-2 !border-zinc-900 !shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:!scale-125 transition-transform !-left-2"
            />
            
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-5 flex justify-center">
                {field.isPrimaryKey ? (
                  <Key size={14} className="text-orange-500" />
                ) : field.isForeignKey ? (
                  <LinkIcon size={14} className="text-blue-500" />
                ) : (
                  <div className="w-1.5 h-1.5 bg-zinc-200 rounded-full group-hover:bg-orange-300 transition-colors" />
                )}
              </div>
              <span className={`truncate tracking-tight ${field.isPrimaryKey ? "font-black text-zinc-900" : "font-bold text-zinc-600"}`}>
                {field.name}
              </span>
            </div>
            
            <span className="text-[9px] font-black font-mono text-zinc-400 bg-zinc-100 px-2 py-0.5 rounded-full uppercase tracking-widest border border-zinc-200">
              {field.type}
            </span>

            <Handle
              type="source"
              position={Position.Right}
              id={`${field.id}-right`}
              className="!w-3.5 !h-3.5 !bg-orange-500 !border-2 !border-zinc-900 !shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:!scale-125 transition-transform !-right-2"
            />
          </div>
        ))}
      </div>
      {data.description && (
        <div className="p-3 bg-zinc-50 border-t-2 border-zinc-100 text-[10px] leading-relaxed text-zinc-500 font-medium italic">
          {data.description}
        </div>
      )}
    </div>
  );
};

export default memo(TableNode);

export type DataType = 'INT' | 'VARCHAR' | 'TEXT' | 'BOOLEAN' | 'DATE' | 'TIMESTAMP' | 'DECIMAL' | 'UUID' | 'JSON';

export interface Field {
  id: string;
  name: string;
  type: DataType;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  isNullable: boolean;
  isUnique: boolean;
  defaultValue?: string;
  comment?: string;
}

export interface Table {
  id: string;
  name: string;
  description?: string;
  fields: Field[];
  position: { x: number; y: number };
}

export interface Relationship {
  id: string;
  sourceTableId: string;
  sourceFieldId: string;
  targetTableId: string;
  targetFieldId: string;
  type: 'one-to-one' | 'one-to-many' | 'many-to-many';
}

export interface Schema {
  tables: Table[];
  relationships: Relationship[];
}

export interface ChatMessage {
  role: 'user' | 'model';
  content: string;
}

import { GoogleGenAI, Type } from "@google/genai";
import { Schema, Table, Field, Relationship } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

const SCHEMA_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    tables: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          description: { type: Type.STRING },
          fields: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                type: { type: Type.STRING, enum: ['INT', 'VARCHAR', 'TEXT', 'BOOLEAN', 'DATE', 'TIMESTAMP', 'DECIMAL', 'UUID', 'JSON'] },
                isPrimaryKey: { type: Type.BOOLEAN },
                isNullable: { type: Type.BOOLEAN },
                isUnique: { type: Type.BOOLEAN },
                comment: { type: Type.STRING }
              },
              required: ['name', 'type', 'isPrimaryKey']
            }
          }
        },
        required: ['name', 'fields']
      }
    },
    relationships: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          sourceTable: { type: Type.STRING },
          sourceField: { type: Type.STRING },
          targetTable: { type: Type.STRING },
          targetField: { type: Type.STRING },
          type: { type: Type.STRING, enum: ['one-to-one', 'one-to-many', 'many-to-many'] }
        },
        required: ['sourceTable', 'sourceField', 'targetTable', 'targetField', 'type']
      }
    }
  }
};

export async function generateSchemaFromPrompt(prompt: string): Promise<Partial<Schema>> {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `As a DBMS expert, design a database schema for: ${prompt}. Return a structured JSON schema.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: SCHEMA_RESPONSE_SCHEMA as any,
    },
  });

  try {
    const rawData = JSON.parse(response.text);
    // Map raw names back to IDs if needed, but for generation we just create new ones
    return rawData;
  } catch (e) {
    console.error("Failed to parse AI response", e);
    return { tables: [], relationships: [] };
  }
}

export async function getExpertAdvice(currentSchema: Schema, question: string): Promise<string> {
  const schemaContext = JSON.stringify(currentSchema, null, 2);
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `You are a DBMS expert. Here is the current database schema:
${schemaContext}

User Question: ${question}

Provide expert advice, normalization checks, and suggestions.`,
  });

  return response.text;
}

export async function parseSqlToSchema(sql: string): Promise<Partial<Schema>> {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `As a DBMS expert, parse the following SQL DDL and convert it into a structured JSON schema. 
    Identify tables, fields (types, PK, Nullable, Unique), and foreign key relationships.
    
    SQL:
    ${sql}`,
    config: {
      responseMimeType: "application/json",
      responseSchema: SCHEMA_RESPONSE_SCHEMA as any,
    },
  });

  try {
    return JSON.parse(response.text);
  } catch (e) {
    console.error("Failed to parse SQL via AI", e);
    return { tables: [], relationships: [] };
  }
}

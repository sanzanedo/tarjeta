import { GoogleGenAI, Type, Schema } from "@google/genai";
import { FeedbackResponse, DiscussionCard } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// Using gemini-2.5-flash for all tasks (text generation, audio analysis)
const TUTOR_MODEL = 'gemini-2.5-flash';

export const generateDiscussionCard = async (topic: string): Promise<DiscussionCard> => {
  try {
    const prompt = `
      Genera una "Tarjeta de Tarea" para la prueba de Expresión Oral del examen DELE B2 sobre el tema: "${topic}".
      
      La tarjeta debe simular la Tarea 1 o 2 del examen (Valoración y opinión).
      Debe contener:
      1. Un título específico y atractivo relacionado con el tema.
      2. Un contexto breve (2-3 líneas) planteando una situación o debate.
      3. Una lista de 3 o 4 puntos clave que el alumno DEBE tratar en su monólogo.

      Responde ÚNICAMENTE con JSON.
    `;
    
    const schema: Schema = {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Título específico de la tarea" },
        context: { type: Type.STRING, description: "Contexto o situación planteada" },
        pointsToDiscuss: { 
          type: Type.ARRAY, 
          items: { type: Type.STRING },
          description: "Lista de puntos que el alumno debe mencionar" 
        }
      },
      required: ["title", "context", "pointsToDiscuss"]
    };

    const response = await ai.models.generateContent({
      model: TUTOR_MODEL,
      contents: {
        parts: [{ text: prompt }],
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: schema
      }
    });

    const jsonText = response.text || "{}";
    return JSON.parse(jsonText) as DiscussionCard;
  } catch (error) {
    console.error("Error generating discussion card:", error);
    // Fallback card
    return {
      title: `Hablemos de ${topic}`,
      context: "Describe tu opinión general sobre este tema y cómo afecta a la sociedad actual.",
      pointsToDiscuss: ["Ventajas y desventajas", "Tu experiencia personal", "Futuro de este tema"]
    };
  }
};

export const transcribeAudio = async (base64Audio: string, mimeType: string): Promise<string> => {
  try {
    const prompt = "Transcribe el siguiente audio exactamente como se habla en español. Si hay pausas o muletillas, inclúyelas para que el texto sea fiel al habla del estudiante.";

    const response = await ai.models.generateContent({
      model: TUTOR_MODEL,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType,
              data: base64Audio
            }
          },
          { text: prompt }
        ]
      }
    });

    return response.text || "";
  } catch (error) {
    console.error("Error transcribing audio:", error);
    throw error;
  }
};

export const evaluateDescription = async (
  card: DiscussionCard,
  studentText: string,
  topic: string,
  base64Audio?: string // Optional audio for pronunciation analysis
): Promise<FeedbackResponse> => {
  try {
    let prompt = `
      Actúa como un examinador oficial del examen DELE B2 de español.
      
      Tarea:
      El alumno debe realizar un monólogo basado en la siguiente TARJETA:
      Título: "${card.title}"
      Contexto: "${card.context}"
      Puntos a tratar: ${card.pointsToDiscuss.join(", ")}
      
      Analiza su respuesta textual: "${studentText}"
      
      Devuelve un análisis detallado en formato JSON siguiendo estrictamente el esquema proporcionado.
      
      CRITERIOS DE EVALUACIÓN:
      1. Gramática y Vocabulario (Riqueza y corrección B2).
      2. Coherencia y Cohesión (Conectores, estructura).
      3. Cumplimiento de la tarea (¿Ha mencionado los puntos de la tarjeta? ¿Es coherente con el tema?).
      
      IMPORTANTE: Desglosa la puntuación en Gramática, Vocabulario y Coherencia (0-10).
    `;

    const parts: any[] = [];

    // If audio is provided, add it to the request and update prompt
    if (base64Audio) {
      parts.push({
        inlineData: {
          mimeType: 'audio/webm', // Assuming standard browser recording format
          data: base64Audio
        }
      });
      prompt += `
        \nADEMÁS: Se ha adjuntado el audio de la respuesta del estudiante.
        Analiza la PRONUNCIACIÓN, entonación y fluidez.
        - Identifica problemas con sonidos específicos (r/rr, j/g, vocales).
        - Añade una puntuación específica para Pronunciación.
        - Proporciona feedback detallado en el campo 'pronunciationFeedback'.
      `;
    } else {
      prompt += `\n(No se proporcionó audio, ignora los campos de pronunciación).`;
    }

    parts.push({ text: prompt });

    const schema: Schema = {
      type: Type.OBJECT,
      properties: {
        grammarCorrections: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              error: { type: Type.STRING, description: "La parte incorrecta del texto original" },
              correction: { type: Type.STRING, description: "La versión corregida" },
              explanation: { type: Type.STRING, description: "Breve explicación gramatical del error" }
            },
            required: ["error", "correction", "explanation"]
          },
          description: "Lista de errores gramaticales encontrados"
        },
        vocabularySuggestions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Lista de 3-5 palabras o expresiones de nivel B2/C1 que mejorarían la descripción"
        },
        coherenceCheck: {
          type: Type.STRING,
          description: "Evaluación de si el alumno ha cubierto los puntos de la tarjeta y si el discurso está bien estructurado."
        },
        pronunciationFeedback: {
          type: Type.STRING,
          description: "Feedback sobre la pronunciación, entonación y fluidez (si hay audio). Si no hay audio, devolver null o string vacío.",
          nullable: true
        },
        score: {
          type: Type.NUMBER,
          description: "Nota global numérica de 0 a 10"
        },
        scoreBreakdown: {
          type: Type.OBJECT,
          properties: {
            grammar: { type: Type.NUMBER, description: "Nota de gramática (0-10)" },
            vocabulary: { type: Type.NUMBER, description: "Nota de riqueza léxica (0-10)" },
            coherence: { type: Type.NUMBER, description: "Nota de cumplimiento de tarea y estructura (0-10)" },
            pronunciation: { type: Type.NUMBER, description: "Nota de pronunciación (0-10) si hay audio, sino 0 o null", nullable: true }
          },
          required: ["grammar", "vocabulary", "coherence"]
        },
        generalAdvice: {
          type: Type.STRING,
          description: "Consejo general alentador para el estudiante"
        }
      },
      required: ["grammarCorrections", "vocabularySuggestions", "coherenceCheck", "score", "scoreBreakdown", "generalAdvice"]
    };

    const response = await ai.models.generateContent({
      model: TUTOR_MODEL,
      contents: {
        parts: parts
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: schema
      }
    });

    const jsonText = response.text || "{}";
    return JSON.parse(jsonText) as FeedbackResponse;
  } catch (error) {
    console.error("Error evaluating description:", error);
    // Return a fallback object in case of error to prevent app crash
    return {
      grammarCorrections: [],
      vocabularySuggestions: [],
      coherenceCheck: "No se pudo verificar la coherencia debido a un error.",
      score: 0,
      scoreBreakdown: { grammar: 0, vocabulary: 0, coherence: 0 },
      generalAdvice: "Hubo un error al procesar tu respuesta. Por favor, inténtalo de nuevo."
    };
  }
};
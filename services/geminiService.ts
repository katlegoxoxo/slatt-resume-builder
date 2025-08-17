

import { GoogleGenAI, Type } from "@google/genai";
import { ResumeData, JobAnalysisResult, ATSCheckResult, JobInsightsResult, LearningResource, CareerPath, MarketTrendsResult, GroundingChunk } from '../types';

if (!process.env.API_KEY) {
    console.error("API_KEY environment variable not set.");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY! });

const resumeParserSchema = {
    type: Type.OBJECT,
    properties: {
        personalInfo: {
            type: Type.OBJECT,
            properties: {
                name: { type: Type.STRING },
                email: { type: Type.STRING },
                phone: { type: Type.STRING },
                linkedin: { type: Type.STRING, description: "Full LinkedIn URL, if available." },
                website: { type: Type.STRING, description: "Personal website or portfolio URL." },
                address: { type: Type.STRING, description: "City and State, e.g., 'San Francisco, CA'." },
            },
        },
        summary: { type: Type.STRING, description: "A professional summary of 2-4 sentences." },
        workExperience: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    id: { type: Type.STRING, description: "A unique identifier like work-1" },
                    jobTitle: { type: Type.STRING },
                    company: { type: Type.STRING },
                    location: { type: Type.STRING },
                    startDate: { type: Type.STRING },
                    endDate: { type: Type.STRING },
                    isCurrent: { type: Type.BOOLEAN, description: "True if this is the current job (e.g., end date is 'Present')." },
                    description: { type: Type.ARRAY, items: { type: Type.STRING }, description: "An array of strings for achievements/responsibilities." }
                },
            }
        },
        education: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    id: { type: Type.STRING, description: "A unique identifier like edu-1" },
                    institution: { type: Type.STRING },
                    degree: { type: Type.STRING },
                    fieldOfStudy: { type: Type.STRING },
                    startDate: { type: Type.STRING },
                    endDate: { type: Type.STRING },
                },
            }
        },
        skills: {
            type: Type.ARRAY,
            description: "A list of professional skills.",
            items: {
                type: Type.OBJECT,
                properties: {
                    id: { type: Type.STRING, description: "A unique identifier like skill-1" },
                    name: { type: Type.STRING }
                },
            }
        },
        projects: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    id: { type: Type.STRING, description: "A unique identifier like proj-1" },
                    name: { type: Type.STRING },
                    description: { type: Type.STRING },
                    url: { type: Type.STRING, description: "A URL to the project, if available." }
                },
            }
        },
    },
    required: ["personalInfo", "summary", "workExperience", "education", "skills"]
};


const jobAnalysisSchema = {
    type: Type.OBJECT,
    properties: {
        matchScore: { type: Type.INTEGER, description: "A score from 0 to 100 representing how well the resume matches the job description." },
        keywordGaps: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Keywords present in the job description but missing from the resume." },
        improvementSuggestions: {
            type: Type.OBJECT,
            properties: {
                summary: { type: Type.STRING, description: "Specific suggestions to improve the resume summary." },
                experience: { type: Type.STRING, description: "Suggestions for improving the work experience section to better align with the job description." }
            }
        },
        missingSkills: { type: Type.ARRAY, items: { type: Type.STRING }, description: "A list of key skills mentioned in the job description that are not on the resume." }
    },
    required: ["matchScore", "keywordGaps", "improvementSuggestions", "missingSkills"],
};

const atsCheckSchema = {
    type: Type.OBJECT,
    properties: {
        atsScore: { type: Type.INTEGER, description: "A score from 0 to 100 for ATS compatibility." },
        suggestions: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Actionable suggestions to improve the ATS score." }
    },
    required: ["atsScore", "suggestions"],
};

const jobInsightsSchema = {
    type: Type.OBJECT,
    properties: {
        requiredExperience: { type: Type.STRING, description: "Summarize the required years of experience, e.g., '5-7 years' or 'Entry-level'." },
        keyTechnologies: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List the top 5-7 key technologies, frameworks, or software mentioned." },
        companyCulture: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List 3-5 bullet points describing the company culture based on the text (e.g., 'fast-paced environment', 'collaborative team')." },
        salaryInfo: { type: Type.STRING, description: "Extract any salary or compensation information. If none is mentioned, state 'Not mentioned'." },
        topResponsibilities: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Identify and list the 3-5 most important responsibilities or duties of the role." },
        idealCandidateProfile: { type: Type.STRING, description: "In 2-3 sentences, create a profile of the ideal candidate, summarizing their key qualifications, skills, and experience." },
        potentialInterviewQuestions: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Based on the job description, generate 3-4 potential interview questions that might be asked for this role." }
    },
    required: ["requiredExperience", "keyTechnologies", "companyCulture", "salaryInfo", "topResponsibilities", "idealCandidateProfile", "potentialInterviewQuestions"],
};

const learningResourcesSchema = {
    type: Type.ARRAY,
    items: {
        type: Type.OBJECT,
        properties: {
            skill: { type: Type.STRING, description: "The skill for which resources are being provided." },
            resources: {
                type: Type.ARRAY,
                items: {
                    type: Type.OBJECT,
                    properties: {
                        title: { type: Type.STRING, description: "The title of the learning resource." },
                        url: { type: Type.STRING, description: "The direct URL to the resource." }
                    },
                    required: ["title", "url"]
                }
            }
        },
        required: ["skill", "resources"]
    }
};

const careerPathSchema = {
    type: Type.ARRAY,
    description: "A list of 2-3 potential career paths based on the user's resume.",
    items: {
        type: Type.OBJECT,
        properties: {
            roleTitle: { type: Type.STRING, description: "The title of the suggested next-step role (e.g., 'Staff Engineer', 'Product Manager')." },
            justification: { type: Type.STRING, description: "A 1-2 sentence explanation of why this is a logical next step." },
            existingSkills: { type: Type.ARRAY, items: { type: Type.STRING }, description: "A list of skills the user already has that are relevant to this new role." },
            skillsToDevelop: { type: Type.ARRAY, items: { type: Type.STRING }, description: "A list of key skills the user would need to acquire for this role." }
        },
        required: ["roleTitle", "justification", "existingSkills", "skillsToDevelop"]
    }
};

export const parseResume = async (file: { data: string; mimeType: string; }): Promise<ResumeData> => {
    try {
        const filePart = {
            inlineData: {
                data: file.data,
                mimeType: file.mimeType,
            },
        };
        const prompt = `
            You are an expert resume parser. Analyze the provided resume document.
            Extract all information and structure it precisely according to the JSON schema.
            Generate a unique ID for each item in the arrays (e.g., 'work-1', 'edu-1').
            If a value is not found, use an empty string or an empty array.
            For work experience, infer if it's the current job based on dates like 'Present'.
            The descriptions for work experience should be an array of strings, where each string is a bullet point from the resume.
        `;
        
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: { parts: [filePart, {text: prompt}] },
            config: {
                responseMimeType: "application/json",
                responseSchema: resumeParserSchema,
            }
        });

        const jsonString = response.text;
        // The result from the API with a response schema is inferred as a readonly type.
        // We perform a deep clone to make it mutable for our app's state.
        const parsedResult = JSON.parse(jsonString);
        const mutableResult: ResumeData = JSON.parse(JSON.stringify(parsedResult));

        // Ensure projects is not undefined as it's optional in schema but required in type
        if (!mutableResult.projects) {
            mutableResult.projects = [];
        }

        return mutableResult;
    } catch (error) {
        console.error("Error parsing resume:", error);
        throw new Error("Failed to parse the resume. The file might be corrupted or in an unsupported format.");
    }
};

export const generateSmartSuggestions = async (jobTitle: string, company: string): Promise<string[]> => {
    try {
        const prompt = `Generate 3-5 impactful, one-sentence resume bullet points for a "${jobTitle}" at "${company}". Focus on achievements and metrics. Return a JSON array of strings.`;
        
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING }
                }
            }
        });

        const jsonString = response.text;
        return JSON.parse(jsonString);
    } catch (error) {
        console.error("Error generating suggestions:", error);
        throw new Error("Failed to generate smart suggestions.");
    }
};

export const improveSummary = async (summary: string): Promise<string> => {
    try {
        const prompt = `Rewrite the following professional summary to be more impactful and achievement-oriented. Keep it concise (3-4 sentences). Output ONLY the rewritten summary text, without any introductory phrases, explanations, or markdown. Original summary: "${summary}"`;
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
        });
        return response.text.trim();
    } catch (error) {
        console.error("Error improving summary:", error);
        throw new Error("Failed to improve the summary.");
    }
};

export const analyzeJobDescription = async (resumeData: Readonly<ResumeData>, jobDescription: string): Promise<JobAnalysisResult> => {
    try {
        const prompt = `
            Analyze the following resume against the job description.
            Resume JSON: ${JSON.stringify(resumeData)}
            Job Description: "${jobDescription}"
            Provide a detailed analysis based on the JSON schema.
            - matchScore: Be critical. A perfect match is rare.
            - keywordGaps: Identify specific technical skills or important nouns from the job description missing in the resume.
            - improvementSuggestions: Give concrete advice on how to tailor the summary and experience sections.
            - missingSkills: List important skills from the job description not found in the resume's skills section.
        `;
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: jobAnalysisSchema,
            }
        });
        const jsonString = response.text;
        return JSON.parse(jsonString);
    } catch (error) {
        console.error("Error analyzing job description:", error);
        throw new Error("Failed to analyze the job description.");
    }
};

export const checkATSCompatibility = async (resumeData: Readonly<ResumeData>): Promise<ATSCheckResult> => {
    try {
        const prompt = `
            Analyze this resume for Applicant Tracking System (ATS) compatibility.
            Resume JSON: ${JSON.stringify(resumeData)}
            Check for common ATS issues like complex formatting (if it can be inferred), non-standard section titles, and lack of keywords. Provide a score and actionable suggestions based on the JSON schema.
        `;
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: atsCheckSchema,
            }
        });
        const jsonString = response.text;
        return JSON.parse(jsonString);
    } catch (error) {
        console.error("Error checking ATS compatibility:", error);
        throw new Error("Failed to check ATS compatibility.");
    }
};

export const generateCoverLetter = async (resumeData: Readonly<ResumeData>, jobDescription: string): Promise<string> => {
    try {
        const prompt = `
            Write a professional and concise cover letter.
            Use the provided resume and job description to tailor the content.
            The tone should be professional but enthusiastic. Highlight 2-3 key qualifications from the resume that match the job description.
            Keep it to 3-4 paragraphs.
            Resume JSON: ${JSON.stringify(resumeData)}
            Job Description: "${jobDescription}"
        `;
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
        });
        return response.text;
    } catch (error) {
        console.error("Error generating cover letter:", error);
        throw new Error("Failed to generate the cover letter.");
    }
};

export const getJobInsights = async (jobDescription: string): Promise<JobInsightsResult> => {
    try {
        const prompt = `
            Analyze the following job description and extract key insights.
            Job Description: "${jobDescription}"
            Structure the output according to the provided JSON schema.
        `;
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: jobInsightsSchema,
            }
        });
        const jsonString = response.text;
        return JSON.parse(jsonString);
    } catch (error) {
        console.error("Error getting job insights:", error);
        throw new Error("Failed to get job insights.");
    }
};

export const getLearningResources = async (skills: readonly string[]): Promise<LearningResource[]> => {
    try {
        const prompt = `
            For the following list of skills, act as a career development expert.
            Find 2-3 high-quality, preferably free, online learning resources (e.g., tutorials, documentation, popular courses) for each skill.
            Skills: ${skills.join(', ')}
            Structure the output according to the provided JSON schema.
        `;
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: learningResourcesSchema,
            }
        });
        const jsonString = response.text;
        return JSON.parse(jsonString);
    } catch (error) {
        console.error("Error getting learning resources:", error);
        throw new Error("Failed to get learning resources.");
    }
};

export const exploreCareerPaths = async (resumeData: Readonly<ResumeData>): Promise<CareerPath[]> => {
    try {
        const prompt = `
            Act as an expert career advisor. Based on the following resume, suggest 2-3 realistic and ambitious career advancements or related roles.
            For each path, provide a brief justification, identify relevant skills the user already possesses, and list the key skills they should develop.
            Resume JSON: ${JSON.stringify(resumeData)}
            Structure the output according to the provided JSON schema.
        `;
        
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: careerPathSchema,
            }
        });

        const jsonString = response.text;
        return JSON.parse(jsonString);
    } catch (error) {
        console.error("Error exploring career paths:", error);
        throw new Error("Failed to explore career paths.");
    }
};

export const suggestSkills = async (context: string, existingSkills: readonly string[]): Promise<string[]> => {
    try {
        const prompt = `
            Based on the job title or summary "${context}" and the user's existing skills [${existingSkills.join(', ')}], suggest 5-7 additional, relevant professional skills.
            Focus on technical skills, software, or methodologies. Do not repeat skills from the existing list.
            Return only a JSON array of strings.
        `;
        
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING }
                }
            }
        });

        const jsonString = response.text;
        return JSON.parse(jsonString);
    } catch (error) {
        console.error("Error suggesting skills:", error);
        throw new Error("Failed to suggest skills.");
    }
};

export const getMarketTrends = async (jobTitle: string, location: string): Promise<MarketTrendsResult> => {
    try {
        const prompt = `
            Act as a career market analyst. For the job title "${jobTitle}" in the region "${location}", provide the following information based on recent web search results:

            **In-Demand Skills:**
            List the top 5-7 most in-demand technical and soft skills. Use a bulleted list.

            **Salary Trends:**
            Provide the typical annual salary range (e.g., "$120,000 - $150,000 USD"). If a range isn't available, provide an average.

            **Top Hiring Companies:**
            List 3-5 major companies known for hiring this role in the specified region. Use a bulleted list.

            Provide a concise, professional summary for each section. Do not add any introductory or concluding text outside of these sections.
        `;

        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: {
                tools: [{ googleSearch: {} }],
            },
        });

        const text = response.text;
        const groundingChunks = (response.candidates?.[0]?.groundingMetadata?.groundingChunks as GroundingChunk[] | undefined) || [];
        
        const skillsMatch = text.match(/\*\*In-Demand Skills:\*\*\s*([\s\S]*?)(?=\*\*|$)/im);
        const inDemandSkills = skillsMatch ? skillsMatch[1].split(/\n-|\* /).map(s => s.trim()).filter(s => s.length > 1) : [];

        const salaryMatch = text.match(/\*\*Salary Trends:\*\*\s*([\s\S]*?)(?=\*\*|$)/im);
        const salaryTrend = salaryMatch ? salaryMatch[1].trim() : "Information not available.";

        const companiesMatch = text.match(/\*\*Top Hiring Companies:\*\*\s*([\s\S]*?)(?=\*\*|$)/im);
        const topCompanies = companiesMatch ? companiesMatch[1].split(/\n-|\* /).map(s => s.trim()).filter(s => s.length > 1) : [];
        
        return {
            inDemandSkills,
            salaryTrend,
            topCompanies,
            sources: groundingChunks,
        };

    } catch (error) {
        console.error("Error getting market trends:", error);
        throw new Error("Failed to analyze market trends. Please try again.");
    }
};
import React, { useState, useCallback, useReducer, useEffect, useRef } from 'react';
import { produce } from 'immer';
import {
  ResumeData, TemplateId, TemplateStyle, JobAnalysisResult, ATSCheckResult, JobInsightsResult, LearningResource, CareerPath, MarketTrendsResult
} from './types';
import { INITIAL_RESUME_DATA, TEMPLATES, FONT_OPTIONS, COLOR_OPTIONS, INITIAL_STYLE } from './constants';
import * as geminiService from './services/geminiService';
import { exportToPDF, exportToDOCX } from './lib/exporter';
import { TemplateRenderer } from './components/TemplateRenderer';
import { IconAnalyze, IconCheck, IconDesign, IconDownload, IconMagic, IconPlus, IconStar, IconTrash, IconUpload, IconWarning, IconInsights, IconCandidateProfile, IconResponsibilities, IconInterviewQuestions, IconLearningPlan, IconExternalLink, IconRocket, IconSun, IconMoon, IconTrendingUp, IconDollarSign, IconBuilding, IconCode } from './components/icons';

// --- Helper Components (defined outside to prevent re-renders) ---

const AnimatedCounter: React.FC<{ endValue: number; duration?: number; }> = ({ endValue, duration = 1500 }) => {
  const [count, setCount] = useState(0);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    let startTime: number | null = null;
    const startValue = 0;

    const animate = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const elapsedTime = timestamp - startTime;
      // Use an easing function for a smoother, more dynamic animation
      const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
      const progress = easeOutCubic(Math.min(elapsedTime / duration, 1));
      
      const nextValue = Math.floor(startValue + (endValue - startValue) * progress);
      setCount(nextValue);

      if (elapsedTime < duration) {
        frameRef.current = requestAnimationFrame(animate);
      } else {
        setCount(endValue); // Ensure it finishes on the exact value
      }
    };
    
    frameRef.current = requestAnimationFrame(animate);

    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, [endValue, duration]);

  return <>{count}</>;
};

const Spinner: React.FC<{className?: string}> = ({className = "h-5 w-5 border-white"}) => (
  <div className={`animate-spin rounded-full border-b-2 ${className}`}></div>
);

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
}
const Input: React.FC<InputProps> = ({ label, ...props }) => (
  <div>
    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">{label}</label>
    <input
      {...props}
      className="mt-1 block w-full px-3 py-2 bg-white dark:bg-gray-700 text-black dark:text-white border border-gray-300 dark:border-gray-600 rounded-md shadow-sm 
                 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm placeholder:text-gray-400 dark:placeholder:text-gray-500"
    />  </div>
);

interface TextAreaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
}
const TextArea: React.FC<TextAreaProps> = ({ label, ...props }) => (
  <div>
    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">{label}</label>
    <textarea {...props} rows={4} className="mt-1 block w-full px-3 py-2 bg-white dark:bg-gray-700 text-black dark:text-white border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm placeholder:text-gray-400 dark:placeholder:text-gray-500" />
  </div>
);


// --- Main App Component ---

type ResumeAction =
  | { type: 'UPDATE_FIELD'; section: keyof ResumeData | 'workExperience' | 'education' | 'skills' | 'projects'; field: string; value: any; index?: number }
  | { type: 'UPDATE_BULLET'; workIndex: number; bulletIndex: number; value: string }
  | { type: 'ADD_ITEM'; section: 'workExperience' | 'education' | 'skills' | 'projects'; payload?: { name: string } }
  | { type: 'REMOVE_ITEM'; section: 'workExperience' | 'education' | 'skills' | 'projects'; id: string }
  | { type: 'SET_RESUME'; resume: ResumeData };

const resumeReducer = produce((draft, action: ResumeAction) => {
  switch (action.type) {
    case 'UPDATE_FIELD':
      if (action.index !== undefined && Array.isArray(draft[action.section])) {
        (draft[action.section] as any[])[action.index][action.field] = action.value;
      } else if (typeof draft[action.section] === 'object' && !Array.isArray(draft[action.section])) {
        (draft[action.section] as any)[action.field] = action.value;
      } else {
        (draft as any)[action.section] = action.value;
      }
      break;
    case 'UPDATE_BULLET':
      draft.workExperience[action.workIndex].description[action.bulletIndex] = action.value;
      break;
    case 'ADD_ITEM': {
      const newId = `${action.section}-${Date.now()}`;
      if (action.section === 'workExperience') draft.workExperience.push({ id: newId, jobTitle: '', company: '', location: '', startDate: '', endDate: '', isCurrent: false, description: [''] });
      if (action.section === 'education') draft.education.push({ id: newId, institution: '', degree: '', fieldOfStudy: '', startDate: '', endDate: '' });
      if (action.section === 'skills') draft.skills.push({ id: newId, name: action.payload?.name || '' });
      if (action.section === 'projects') draft.projects.push({ id: newId, name: '', description: '', url: '' });
      break;
    }
    case 'REMOVE_ITEM':
      (draft[action.section] as any[]) = (draft[action.section] as any[]).filter(item => item.id !== action.id);
      break;
    case 'SET_RESUME':
      return action.resume;
  }
});


export default function App() {
  const [resumeData, dispatch] = useReducer(resumeReducer, INITIAL_RESUME_DATA);
  const [template, setTemplate] = useState<TemplateId>(TemplateId.MODERN);
  const [style, setStyle] = useState<TemplateStyle>(INITIAL_STYLE);
  const [jobDescription, setJobDescription] = useState<string>('');
  const [analysis, setAnalysis] = useState<JobAnalysisResult | null>(null);
  const [atsCheck, setAtsCheck] = useState<ATSCheckResult | null>(null);
  const [jobInsights, setJobInsights] = useState<JobInsightsResult | null>(null);
  const [learningPlan, setLearningPlan] = useState<LearningResource[] | null>(null);
  const [careerPaths, setCareerPaths] = useState<CareerPath[] | null>(null);
  const [marketTrends, setMarketTrends] = useState<MarketTrendsResult | null>(null);
  const [careerAnalysisInputs, setCareerAnalysisInputs] = useState({ jobTitle: '', location: '' });
  const [loading, setLoading] = useState({ analysis: false, ats: false, suggestions: '', parsing: false, coverLetter: false, improveSummary: false, jobInsights: false, learningPlan: false, careerPaths: false, skillSuggestions: false, marketTrends: false });
  const [activeTab, setActiveTab] = useState('edit');
  const [coverLetter, setCoverLetter] = useState<string | null>(null);
  const [theme, setTheme] = useState(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) return savedTheme;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    if (theme === 'dark') {
        document.documentElement.classList.add('dark');
    } else {
        document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    if (resumeData.workExperience.length > 0 && careerAnalysisInputs.jobTitle === '') {
      setCareerAnalysisInputs(prev => ({ ...prev, jobTitle: resumeData.workExperience[0].jobTitle }));
    }
  }, [resumeData.workExperience, careerAnalysisInputs.jobTitle]);

  const toggleTheme = () => {
    setTheme(prevTheme => prevTheme === 'light' ? 'dark' : 'light');
  };

  const handleFieldChange = (section: keyof ResumeData | 'workExperience' | 'education' | 'skills' | 'projects', field: string, value: any, index?: number) => {
    dispatch({ type: 'UPDATE_FIELD', section, field, value, index });
  };
  const handleBulletChange = (workIndex: number, bulletIndex: number, value: string) => {
    dispatch({ type: 'UPDATE_BULLET', workIndex, bulletIndex, value });
  };

  const handleAddItem = (section: 'workExperience' | 'education' | 'skills' | 'projects') => dispatch({ type: 'ADD_ITEM', section });
  const handleRemoveItem = (section: 'workExperience' | 'education' | 'skills' | 'projects', id: string) => dispatch({ type: 'REMOVE_ITEM', section, id });

  const handleResumeUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(prev => ({ ...prev, parsing: true }));
    
    const reader = new FileReader();
    reader.onload = async (event) => {
        try {
            const dataUrl = event.target?.result as string;
            const base64Data = dataUrl.split(',')[1];
            if (!base64Data) throw new Error("Could not read file data.");
            
            const parsedData = await geminiService.parseResume({
                data: base64Data,
                mimeType: file.type,
            });

            dispatch({ type: 'SET_RESUME', resume: parsedData });
            setActiveTab('edit'); // Switch to edit tab to show results
            alert("Your resume has been parsed and the form has been filled out!");

        } catch (error) {
            console.error(error);
            alert((error as Error).message);
        } finally {
            setLoading(prev => ({ ...prev, parsing: false }));
            e.target.value = ''; // Reset file input
        }
    };
    reader.onerror = () => {
        alert("Failed to read the file.");
        setLoading(prev => ({ ...prev, parsing: false }));
        e.target.value = '';
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateSuggestions = async (workIndex: number) => {
    const job = resumeData.workExperience[workIndex];
    if (!job.jobTitle || !job.company) {
      alert("Please enter a Job Title and Company first.");
      return;
    }
    setLoading(prev => ({ ...prev, suggestions: job.id }));
    try {
      const suggestions = await geminiService.generateSmartSuggestions(job.jobTitle, job.company);
      handleFieldChange('workExperience', 'description', suggestions, workIndex);
    } catch (error) {
      console.error(error);
      alert((error as Error).message);
    } finally {
      setLoading(prev => ({ ...prev, suggestions: '' }));
    }
  };
  
  const handleImproveSummary = async () => {
    if (!resumeData.summary) {
        alert("Please write a summary first.");
        return;
    }
    setLoading(prev => ({ ...prev, improveSummary: true }));
    try {
        const improvedSummary = await geminiService.improveSummary(resumeData.summary);
        handleFieldChange('summary', 'summary', improvedSummary);
    } catch (error) {
        alert((error as Error).message);
    } finally {
        setLoading(prev => ({ ...prev, improveSummary: false }));
    }
  };

  const handleSuggestSkills = async () => {
    const jobTitle = resumeData.workExperience[0]?.jobTitle;
    const summary = resumeData.summary;

    if (!jobTitle && !summary) {
      alert("Please fill in your most recent Job Title or a Professional Summary to get skill suggestions.");
      return;
    }

    const context = jobTitle || summary;
    const existingSkills = resumeData.skills.map(s => s.name).filter(Boolean);

    setLoading(prev => ({ ...prev, skillSuggestions: true }));
    try {
      const suggestedSkills = await geminiService.suggestSkills(context, existingSkills);
      const newSkills = suggestedSkills.filter(
        suggested => !existingSkills.some(existing => existing.toLowerCase() === suggested.toLowerCase())
      );

      newSkills.forEach(skillName => {
        dispatch({ type: 'ADD_ITEM', section: 'skills', payload: { name: skillName } });
      });
    } catch (error) {
      alert((error as Error).message);
    } finally {
      setLoading(prev => ({ ...prev, skillSuggestions: false }));
    }
  };

  const handleAnalyzeJob = useCallback(async () => {
    if (!jobDescription.trim()) {
      alert("Please paste a job description first.");
      return;
    }
    setLoading(prev => ({ ...prev, analysis: true }));
    setAnalysis(null);
    setCoverLetter(null);
    setJobInsights(null);
    setLearningPlan(null);
    try {
      const result = await geminiService.analyzeJobDescription(resumeData, jobDescription);
      setAnalysis(result);
    } catch (error) {
      alert((error as Error).message);
    } finally {
      setLoading(prev => ({ ...prev, analysis: false }));
    }
  }, [resumeData, jobDescription]);

  const handleAtsCheck = useCallback(async () => {
    setLoading(prev => ({ ...prev, ats: true }));
    setAtsCheck(null);
    try {
      const result = await geminiService.checkATSCompatibility(resumeData);
      setAtsCheck(result);
    } catch (error) {
      alert((error as Error).message);
    } finally {
      setLoading(prev => ({ ...prev, ats: false }));
    }
  }, [resumeData]);

  const handleGetJobInsights = useCallback(async () => {
    if (!jobDescription.trim()) {
        alert("Please paste a job description first.");
        return;
    }
    setLoading(prev => ({ ...prev, jobInsights: true }));
    setJobInsights(null);
    try {
        const result = await geminiService.getJobInsights(jobDescription);
        setJobInsights(result);
    } catch (error) {
        alert((error as Error).message);
    } finally {
        setLoading(prev => ({ ...prev, jobInsights: false }));
    }
  }, [jobDescription]);

  const createLearningPlan = useCallback(async (skills: readonly string[]) => {
    if (!skills || skills.length === 0) {
        // This is not an error, just means no plan needed.
        // Set to empty array to show a "no skills needed" message or hide the section.
        setLearningPlan([]);
        return;
    }
    setLoading(prev => ({ ...prev, learningPlan: true }));
    setLearningPlan(null);
    try {
        const result = await geminiService.getLearningResources(skills);
        setLearningPlan(result);
    } catch (error) {
        alert((error as Error).message);
    } finally {
        setLoading(prev => ({ ...prev, learningPlan: false }));
    }
  }, []);

  const handleGenerateCoverLetter = async () => {
    if (!jobDescription.trim() || !analysis) {
        alert("Please analyze a job description first.");
        return;
    }
    setLoading(prev => ({ ...prev, coverLetter: true }));
    setCoverLetter(null);
    try {
        const result = await geminiService.generateCoverLetter(resumeData, jobDescription);
        setCoverLetter(result);
    } catch (error) {
        alert((error as Error).message);
    } finally {
        setLoading(prev => ({ ...prev, coverLetter: false }));
    }
  };
  
  const handleExploreCareerPaths = useCallback(async () => {
    setLoading(prev => ({ ...prev, careerPaths: true }));
    setCareerPaths(null);
    setLearningPlan(null);
    try {
      const result = await geminiService.exploreCareerPaths(resumeData);
      setCareerPaths(result);
    } catch (error) {
      alert((error as Error).message);
    } finally {
      setLoading(prev => ({ ...prev, careerPaths: false }));
    }
  }, [resumeData]);

  const handleAnalyzeMarketTrends = useCallback(async () => {
    if (!careerAnalysisInputs.jobTitle.trim() || !careerAnalysisInputs.location.trim()) {
        alert("Please provide a desired job title and a location.");
        return;
    }
    setLoading(prev => ({ ...prev, marketTrends: true, learningPlan: true }));
    setMarketTrends(null);
    setLearningPlan(null);
    try {
        const trends = await geminiService.getMarketTrends(careerAnalysisInputs.jobTitle, careerAnalysisInputs.location);
        setMarketTrends(trends);

        const existingSkills = new Set(resumeData.skills.map(s => s.name.toLowerCase()));
        const skillsToDevelop = trends.inDemandSkills.filter(skill => !existingSkills.has(skill.toLowerCase()));
        
        await createLearningPlan(skillsToDevelop);

    } catch (error) {
        alert((error as Error).message);
    } finally {
        setLoading(prev => ({ ...prev, marketTrends: false, learningPlan: false }));
    }
  }, [careerAnalysisInputs, resumeData.skills, createLearningPlan]);

  const renderForm = () => (
    <div className="space-y-6">
      {/* Personal Info */}
      <div className="p-4 bg-white dark:bg-gray-800 rounded-lg shadow">
        <h3 className="font-bold text-lg mb-4 dark:text-gray-100">Personal Information</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input label="Full Name" placeholder="e.g., Jane Doe" value={resumeData.personalInfo.name} onChange={e => handleFieldChange('personalInfo', 'name', e.target.value)} />
          <Input label="Email" type="email" placeholder="e.g., jane.doe@example.com" value={resumeData.personalInfo.email} onChange={e => handleFieldChange('personalInfo', 'email', e.target.value)} />
          <Input label="Phone" type="tel" placeholder="e.g., 123-456-7890" value={resumeData.personalInfo.phone} onChange={e => handleFieldChange('personalInfo', 'phone', e.target.value)} />
          <Input label="LinkedIn" placeholder="e.g., linkedin.com/in/janedoe" value={resumeData.personalInfo.linkedin} onChange={e => handleFieldChange('personalInfo', 'linkedin', e.target.value)} />
          <Input label="Website/Portfolio" placeholder="e.g., janedoe.dev" value={resumeData.personalInfo.website} onChange={e => handleFieldChange('personalInfo', 'website', e.target.value)} />
          <Input label="Address" placeholder="e.g., San Francisco, CA" value={resumeData.personalInfo.address} onChange={e => handleFieldChange('personalInfo', 'address', e.target.value)} />
        </div>
      </div>

      {/* Summary */}
        <div className="p-4 bg-white dark:bg-gray-800 rounded-lg shadow">
            <h3 className="font-bold text-lg mb-2 dark:text-gray-100">Professional Summary</h3>
            <div className="relative">
                <TextArea label="" placeholder="A brief, compelling summary of your career, skills, and goals." value={resumeData.summary} onChange={e => handleFieldChange('summary', 'summary', e.target.value)} />
                <button
                    onClick={handleImproveSummary}
                    disabled={loading.improveSummary}
                    title="Improve with AI"
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-primary hover:bg-primary-dark text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary disabled:bg-gray-400"
                >
                    {loading.improveSummary ? <Spinner className="h-4 w-4" /> : <IconMagic className="w-4 h-4" />}
                </button>
            </div>
        </div>

      {/* Work Experience */}
      <div>
        <h3 className="font-bold text-lg mb-4 dark:text-gray-100">Work Experience</h3>
        {resumeData.workExperience.map((job, index) => (
          <div key={job.id} className="p-4 bg-white dark:bg-gray-800 rounded-lg shadow mb-4 relative">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input label="Job Title" placeholder="e.g., Senior Software Engineer" value={job.jobTitle} onChange={e => handleFieldChange('workExperience', 'jobTitle', e.target.value, index)} />
              <Input label="Company" placeholder="e.g., Tech Solutions Inc." value={job.company} onChange={e => handleFieldChange('workExperience', 'company', e.target.value, index)} />
              <Input label="Location" placeholder="e.g., San Francisco, CA" value={job.location} onChange={e => handleFieldChange('workExperience', 'location', e.target.value, index)} />
              <div className="flex space-x-4">
                <Input label="Start Date" placeholder="e.g., Jan 2018" value={job.startDate} onChange={e => handleFieldChange('workExperience', 'startDate', e.target.value, index)} />
                <Input label="End Date" placeholder="e.g., Present" value={job.endDate} onChange={e => handleFieldChange('workExperience', 'endDate', e.target.value, index)} disabled={job.isCurrent} />
              </div>
            </div>
            <div className="mt-4">
              <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Description / Achievements</h4>
              {job.description.map((desc, descIndex) => (
                <input key={descIndex} value={desc}
                  placeholder="Describe an achievement or responsibility"
                  onChange={e => handleBulletChange(index, descIndex, e.target.value)}
                  className="mb-2 block w-full px-3 py-2 bg-white dark:bg-gray-700 text-black dark:text-white border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm placeholder:text-gray-400 dark:placeholder:text-gray-500"
                />
              ))}
              <button
                onClick={() => handleGenerateSuggestions(index)}
                disabled={loading.suggestions === job.id}
                className="mt-2 text-sm inline-flex items-center px-3 py-1.5 border border-transparent font-medium rounded-md shadow-sm text-white bg-primary hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary"
              >
                {loading.suggestions === job.id ? <Spinner className="h-4 w-4 border-white"/> : <IconMagic className="w-4 h-4 mr-2" />}
                AI Suggestions
              </button>
            </div>
            <button onClick={() => handleRemoveItem('workExperience', job.id)} className="absolute top-2 right-2 text-gray-400 hover:text-red-500"><IconTrash className="w-5 h-5" /></button>
          </div>
        ))}
        <button onClick={() => handleAddItem('workExperience')} className="mt-2 text-sm inline-flex items-center text-primary hover:text-primary-dark font-semibold"><IconPlus className="w-4 h-4 mr-1" /> Add Experience</button>
      </div>

       {/* Education */}
      <div>
        <h3 className="font-bold text-lg mb-4 mt-6 dark:text-gray-100">Education</h3>
        {resumeData.education.map((edu, index) => (
            <div key={edu.id} className="p-4 bg-white dark:bg-gray-800 rounded-lg shadow mb-4 relative">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input label="Institution" placeholder="e.g., State University" value={edu.institution} onChange={e => handleFieldChange('education', 'institution', e.target.value, index)} />
                    <Input label="Degree" placeholder="e.g., Master of Science" value={edu.degree} onChange={e => handleFieldChange('education', 'degree', e.target.value, index)} />
                    <Input label="Field of Study" placeholder="e.g., Computer Science" value={edu.fieldOfStudy} onChange={e => handleFieldChange('education', 'fieldOfStudy', e.target.value, index)} />
                    <div className="flex space-x-4">
                        <Input label="Start Date" placeholder="e.g., 2013" value={edu.startDate} onChange={e => handleFieldChange('education', 'startDate', e.target.value, index)} />
                        <Input label="End Date" placeholder="e.g., 2015" value={edu.endDate} onChange={e => handleFieldChange('education', 'endDate', e.target.value, index)} />
                    </div>
                </div>
                <button onClick={() => handleRemoveItem('education', edu.id)} className="absolute top-2 right-2 text-gray-400 hover:text-red-500"><IconTrash className="w-5 h-5" /></button>
            </div>
        ))}
        <button onClick={() => handleAddItem('education')} className="mt-2 text-sm inline-flex items-center text-primary hover:text-primary-dark font-semibold"><IconPlus className="w-4 h-4 mr-1" /> Add Education</button>
      </div>

       {/* Skills */}
      <div>
        <h3 className="font-bold text-lg mb-4 mt-6 dark:text-gray-100">Skills</h3>
        <div className="p-4 bg-white dark:bg-gray-800 rounded-lg shadow">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {resumeData.skills.map((skill, index) => (
                <div key={skill.id} className="relative">
                    <input value={skill.name} onChange={e => handleFieldChange('skills', 'name', e.target.value, index)}
                        className="w-full pr-8 px-3 py-2 bg-white dark:bg-gray-700 text-black dark:text-white border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary focus:border-primary sm:text-sm placeholder:text-gray-400 dark:placeholder:text-gray-500"
                        placeholder="e.g., TypeScript"
                    />
                    <button onClick={() => handleRemoveItem('skills', skill.id)} className="absolute top-1/2 right-2 -translate-y-1/2 text-gray-400 hover:text-red-500"><IconTrash className="w-4 h-4" /></button>
                </div>
            ))}
            </div>
            <div className="mt-4 flex items-center gap-4">
                <button onClick={() => handleAddItem('skills')} className="text-sm inline-flex items-center text-primary hover:text-primary-dark font-semibold"><IconPlus className="w-4 h-4 mr-1" /> Add Skill</button>
                <button
                    onClick={handleSuggestSkills}
                    disabled={loading.skillSuggestions}
                    className="text-sm inline-flex items-center px-3 py-1.5 border border-transparent font-medium rounded-md shadow-sm text-white bg-primary hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary disabled:bg-gray-400"
                >
                    {loading.skillSuggestions ? <Spinner className="h-4 w-4"/> : <IconMagic className="w-4 h-4 mr-2" />}
                    Suggest Skills
                </button>
            </div>
        </div>
      </div>

       {/* Projects */}
        <div>
            <h3 className="font-bold text-lg mb-4 mt-6 dark:text-gray-100">Projects</h3>
            {resumeData.projects.map((proj, index) => (
                <div key={proj.id} className="p-4 bg-white dark:bg-gray-800 rounded-lg shadow mb-4 relative">
                    <div className="grid grid-cols-1 gap-4">
                        <Input label="Project Name" placeholder="e.g., Portfolio Website" value={proj.name} onChange={e => handleFieldChange('projects', 'name', e.target.value, index)} />
                        <Input label="Project URL" placeholder="e.g., myproject.com" value={proj.url} onChange={e => handleFieldChange('projects', 'url', e.target.value, index)} />
                        <TextArea label="Description" placeholder="A brief description of the project." value={proj.description} onChange={e => handleFieldChange('projects', 'description', e.target.value, index)} />
                    </div>
                    <button onClick={() => handleRemoveItem('projects', proj.id)} className="absolute top-2 right-2 text-gray-400 hover:text-red-500"><IconTrash className="w-5 h-5" /></button>
                </div>
            ))}
            <button onClick={() => handleAddItem('projects')} className="mt-2 text-sm inline-flex items-center text-primary hover:text-primary-dark font-semibold"><IconPlus className="w-4 h-4 mr-1" /> Add Project</button>
        </div>
    </div>
  );

  const renderJobAnalysis = () => (
    <div className="space-y-6">
      <div>
        <h3 className="font-bold text-lg mb-2 dark:text-gray-100">Job Description Analysis</h3>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">Analyze your resume against a specific job description to identify gaps and get tailoring suggestions.</p>
        <TextArea label="Job Description" placeholder="Paste a job description here to enable analysis tools." value={jobDescription} onChange={e => setJobDescription(e.target.value)} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
            <button
              onClick={handleAnalyzeJob}
              disabled={loading.analysis || loading.jobInsights || !jobDescription.trim()}
              className="w-full inline-flex justify-center items-center px-4 py-2 border border-transparent font-medium rounded-md shadow-sm text-white bg-primary hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary disabled:bg-gray-400"
            >
              {loading.analysis ? <Spinner /> : <IconAnalyze className="w-5 h-5 mr-2" />}
              Analyze Match
            </button>
            <button
                onClick={handleGetJobInsights}
                disabled={loading.jobInsights || loading.analysis || !jobDescription.trim()}
                className="w-full inline-flex justify-center items-center px-4 py-2 border border-gray-300 dark:border-gray-600 font-medium rounded-md shadow-sm text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary disabled:bg-gray-400"
            >
                {loading.jobInsights ? <Spinner className="text-gray-700 dark:text-gray-200" /> : <IconInsights className="w-5 h-5 mr-2" />}
                Get Job Insights
            </button>
        </div>
      </div>
       {jobInsights && (
        <div className="p-6 bg-white dark:bg-gray-800 rounded-lg shadow-md animate-fade-in-up">
            <h4 className="font-bold text-lg mb-4 flex items-center dark:text-gray-100"><IconInsights className="w-5 h-5 mr-2 text-primary"/> AI-Powered Job Dossier</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Left Column */}
              <div className="space-y-5">
                <div>
                  <h5 className="font-semibold flex items-center mb-2 text-gray-800 dark:text-gray-200"><IconCandidateProfile className="w-5 h-5 mr-2 text-secondary" /> Ideal Candidate Profile</h5>
                  <p className="text-sm text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-700 p-3 rounded-md border border-gray-200 dark:border-gray-600">{jobInsights.idealCandidateProfile}</p>
                </div>
                <div>
                  <h5 className="font-semibold flex items-center mb-2 text-gray-800 dark:text-gray-200"><IconResponsibilities className="w-5 h-5 mr-2 text-secondary" /> Top Responsibilities</h5>
                  <ul className="list-disc list-inside space-y-1.5 text-sm text-gray-700 dark:text-gray-300 pl-2">
                    {jobInsights.topResponsibilities.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                </div>
              </div>
              {/* Right Column */}
              <div className="space-y-5">
                <div>
                  <h5 className="font-semibold flex items-center mb-2 text-gray-800 dark:text-gray-200">Key Technologies</h5>
                  <div className="flex flex-wrap gap-2">
                    {jobInsights.keyTechnologies.map(k => <span key={k} className="bg-blue-100 text-blue-800 text-xs font-medium px-2.5 py-0.5 rounded-full">{k}</span>)}
                  </div>
                </div>
                <div>
                  <h5 className="font-semibold flex items-center mb-2 text-gray-800 dark:text-gray-200">Company Culture</h5>
                  <ul className="list-disc list-inside space-y-1.5 text-sm text-gray-700 dark:text-gray-300 pl-2">
                    {jobInsights.companyCulture.map((c, i) => <li key={i}>{c}</li>)}
                  </ul>
                </div>
                <div>
                    <p className="text-sm text-gray-700 dark:text-gray-300"><strong className="font-semibold text-gray-800 dark:text-gray-200">Experience:</strong> {jobInsights.requiredExperience}</p>
                    <p className="text-sm text-gray-700 dark:text-gray-300"><strong className="font-semibold text-gray-800 dark:text-gray-200">Salary:</strong> {jobInsights.salaryInfo}</p>
                </div>
              </div>
            </div>
            {/* Interview Questions - Full Width */}
            <div className="mt-6 pt-4 border-t border-gray-200 dark:border-gray-700">
              <h5 className="font-semibold flex items-center mb-3 text-gray-800 dark:text-gray-200"><IconInterviewQuestions className="w-5 h-5 mr-2 text-secondary" /> Potential Interview Questions</h5>
              <div className="space-y-2">
                {jobInsights.potentialInterviewQuestions.map((q, i) => (
                  <div key={i} className="p-2.5 bg-green-50 dark:bg-green-900/50 text-green-900 dark:text-green-200 text-sm rounded-md flex items-start">
                    <IconStar className="w-3.5 h-3.5 mr-2 mt-0.5 text-green-500 flex-shrink-0" />
                    <span>{q}</span>
                  </div>
                ))}
              </div>
            </div>
        </div>
      )}
      {analysis && (
        <div className="p-4 bg-white dark:bg-gray-800 rounded-lg shadow-md animate-fade-in-up">
          <h4 className="font-bold text-lg mb-4 dark:text-gray-100">Analysis Report</h4>
          <div className="text-center mb-4">
            <p className="text-gray-600 dark:text-gray-400">Match Score</p>
            <p className={`text-5xl font-bold ${analysis.matchScore > 75 ? 'text-green-500' : 'text-yellow-500'}`}>{analysis.matchScore}%</p>
          </div>
          <div className="space-y-4">
            <div>
              <h5 className="font-semibold flex items-center dark:text-gray-200"><IconStar className="w-4 h-4 mr-2 text-green-500" /> Improvement Suggestions</h5>
              <ul className="list-disc list-inside text-sm text-gray-700 dark:text-gray-300 mt-1 pl-2">
                {analysis.improvementSuggestions.summary && <li><strong>Summary:</strong> {analysis.improvementSuggestions.summary}</li>}
                {analysis.improvementSuggestions.experience && <li><strong>Experience:</strong> {analysis.improvementSuggestions.experience}</li>}
              </ul>
            </div>
            <div>
              <h5 className="font-semibold flex items-center dark:text-gray-200"><IconWarning className="w-4 h-4 mr-2 text-yellow-500" /> Keyword Gaps</h5>
              <div className="flex flex-wrap gap-2 mt-2">
                {analysis.keywordGaps.map(k => <span key={k} className="bg-yellow-100 text-yellow-800 text-xs font-medium px-2.5 py-0.5 rounded-full">{k}</span>)}
              </div>
            </div>
            <div>
              <h5 className="font-semibold flex items-center dark:text-gray-200"><IconWarning className="w-4 h-4 mr-2 text-red-500" /> Missing Skills</h5>
              <div className="flex flex-wrap gap-2 mt-2">
                {analysis.missingSkills.map(k => <span key={k} className="bg-red-100 text-red-800 text-xs font-medium px-2.5 py-0.5 rounded-full">{k}</span>)}
              </div>
            </div>
            {analysis.missingSkills.length > 0 && (
                <div className="pt-4 border-t dark:border-gray-700">
                    <button
                        onClick={() => createLearningPlan(analysis.missingSkills)}
                        disabled={loading.learningPlan}
                        className="w-full inline-flex justify-center items-center px-4 py-2 border border-transparent font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
                    >
                        {loading.learningPlan ? <Spinner /> : <IconLearningPlan className="w-5 h-5 mr-2" />}
                        Create Learning Plan for Job
                    </button>
                </div>
            )}
          </div>
        </div>
      )}
       {(learningPlan && learningPlan.length > 0) && (
        <div className="mt-4 p-6 bg-white dark:bg-gray-800 rounded-lg shadow-md animate-fade-in-up">
            <h4 className="font-bold text-lg mb-4 flex items-center text-gray-900 dark:text-gray-100"><IconLearningPlan className="w-5 h-5 mr-2 text-blue-600" /> Your Custom Learning Plan</h4>
            <div className="space-y-4">
                {learningPlan.map(item => (
                    <div key={item.skill} className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-700">
                        <h5 className="font-semibold text-gray-800 dark:text-gray-200">{item.skill}</h5>
                        <ul className="mt-2 space-y-1.5">
                            {item.resources.map(resource => (
                                <li key={resource.url}>
                                    <a href={resource.url} target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline flex items-center group">
                                        <IconExternalLink className="w-3.5 h-3.5 mr-2 text-gray-400 group-hover:text-primary transition-colors" />
                                        <span>{resource.title}</span>
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
        </div>
       )}
      {analysis && (
        <div className="mt-6 animate-fade-in-up">
          <h3 className="font-bold text-lg mb-2 dark:text-gray-100">AI Cover Letter Generator</h3>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">Generate a tailored cover letter for this job based on your resume.</p>
          <button
            onClick={handleGenerateCoverLetter}
            disabled={loading.coverLetter || loading.analysis}
            className="w-full inline-flex justify-center items-center px-4 py-2 border border-transparent font-medium rounded-md shadow-sm text-white bg-primary hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary"
          >
            {loading.coverLetter ? <Spinner /> : <IconMagic className="w-5 h-5 mr-2" />}
            Generate Cover Letter
          </button>
          {loading.coverLetter && <div className="text-center p-4 dark:text-gray-300">Generating your cover letter...</div>}
          {coverLetter && (
              <div className="mt-4 p-4 bg-white dark:bg-gray-800 rounded-lg shadow-md">
                  <h4 className="font-semibold text-gray-800 dark:text-gray-200 mb-2">Your Generated Cover Letter:</h4>
                  <TextArea
                      label=""
                      value={coverLetter}
                      onChange={(e) => setCoverLetter(e.target.value)}
                      rows={15}
                      className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md text-sm bg-white dark:bg-gray-700"
                      placeholder="Your cover letter will appear here..."
                  />
                  <button
                      onClick={() => {
                        navigator.clipboard.writeText(coverLetter);
                        alert('Copied to clipboard!');
                      }}
                      className="mt-2 text-sm inline-flex items-center px-3 py-1.5 border border-transparent font-medium rounded-md shadow-sm text-white bg-secondary hover:bg-gray-700"
                  >
                      Copy to Clipboard
                  </button>
              </div>
          )}
        </div>
      )}
    </div>
  );
  
  const renderCareerStrategy = () => (
    <div className="space-y-6">
        {/* Market Trends */}
        <div className="p-4 bg-white dark:bg-gray-800 rounded-lg shadow">
            <h3 className="font-bold text-lg mb-2 dark:text-gray-100">Market Trends Analysis</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">Analyze the job market for your desired role to uncover in-demand skills, salary trends, and top hiring companies.</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <Input label="Desired Job Title" placeholder="e.g., Product Manager" value={careerAnalysisInputs.jobTitle} onChange={e => setCareerAnalysisInputs(prev => ({...prev, jobTitle: e.target.value}))} />
                <Input label="Location" placeholder="e.g., New York, NY" value={careerAnalysisInputs.location} onChange={e => setCareerAnalysisInputs(prev => ({...prev, location: e.target.value}))} />
            </div>
            <button
                onClick={handleAnalyzeMarketTrends}
                disabled={loading.marketTrends}
                className="w-full inline-flex justify-center items-center px-4 py-2 border border-transparent font-medium rounded-md shadow-sm text-white bg-primary hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary disabled:bg-gray-400"
            >
                {loading.marketTrends ? <Spinner /> : <IconTrendingUp className="w-5 h-5 mr-2" />}
                Analyze Market
            </button>
        </div>

        {marketTrends && (
             <div className="p-6 bg-white dark:bg-gray-800 rounded-lg shadow-md animate-fade-in-up">
                <h4 className="font-bold text-lg mb-4 flex items-center text-gray-900 dark:text-gray-100"><IconTrendingUp className="w-5 h-5 mr-2 text-primary"/> Market Insights for "{careerAnalysisInputs.jobTitle}"</h4>
                <div className="space-y-5">
                    <div>
                        <h5 className="font-semibold flex items-center mb-2 text-gray-800 dark:text-gray-200"><IconCode className="w-5 h-5 mr-2 text-secondary" /> In-Demand Skills</h5>
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                            {marketTrends.inDemandSkills.join(', ')}
                        </p>
                    </div>
                     <div>
                        <h5 className="font-semibold flex items-center mb-2 text-gray-800 dark:text-gray-200"><IconDollarSign className="w-5 h-5 mr-2 text-secondary" /> Salary Trend</h5>
                        <p className="text-sm text-gray-600 dark:text-gray-400">{marketTrends.salaryTrend}</p>
                    </div>
                     <div>
                        <h5 className="font-semibold flex items-center mb-2 text-gray-800 dark:text-gray-200"><IconBuilding className="w-5 h-5 mr-2 text-secondary" /> Top Hiring Companies</h5>
                        <ul className="list-disc list-inside space-y-1.5 text-sm text-gray-700 dark:text-gray-300 pl-2">
                            {marketTrends.topCompanies.map((c, i) => <li key={i}>{c}</li>)}
                        </ul>
                    </div>
                </div>
                {marketTrends.sources.length > 0 && (
                    <div className="mt-6 pt-4 border-t border-gray-200 dark:border-gray-700">
                        <h6 className="font-semibold text-xs uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">Sources</h6>
                        <ul className="space-y-1 max-h-32 overflow-y-auto">
                            {marketTrends.sources.map((source, index) => (
                                source.web && <li key={index}>
                                    <a href={source.web.uri} target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline flex items-center group">
                                        <IconExternalLink className="w-3.5 h-3.5 mr-2 text-gray-400 group-hover:text-primary transition-colors flex-shrink-0" />
                                        <span className="truncate" title={source.web.title}>{source.web.title || source.web.uri}</span>
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        )}

        {(learningPlan) && (
            <div className="p-6 bg-white dark:bg-gray-800 rounded-lg shadow-md animate-fade-in-up">
                <h4 className="font-bold text-lg mb-4 flex items-center text-gray-900 dark:text-gray-100"><IconLearningPlan className="w-5 h-5 mr-2 text-blue-600" /> Your Personalized Skill-Up Plan</h4>
                {learningPlan.length > 0 ? (
                    <div className="space-y-4">
                        {learningPlan.map(item => (
                            <div key={item.skill} className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-700">
                                <h5 className="font-semibold text-gray-800 dark:text-gray-200">{item.skill}</h5>
                                <ul className="mt-2 space-y-1.5">
                                    {item.resources.map(resource => (
                                        <li key={resource.url}>
                                            <a href={resource.url} target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline flex items-center group">
                                                <IconExternalLink className="w-3.5 h-3.5 mr-2 text-gray-400 group-hover:text-primary transition-colors" />
                                                <span>{resource.title}</span>
                                            </a>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-sm text-gray-600 dark:text-gray-400">Based on the market analysis, your current skills are well-aligned! No new learning plan was generated.</p>
                )}
            </div>
        )}

        {/* Career Paths */}
        <div className="p-4 bg-white dark:bg-gray-800 rounded-lg shadow">
            <h3 className="font-bold text-lg mb-2 dark:text-gray-100">Future Career Path Explorer</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">Discover potential next steps in your career based on your current resume.</p>
            <button
                onClick={handleExploreCareerPaths}
                disabled={loading.careerPaths}
                className="w-full inline-flex justify-center items-center px-4 py-2 border border-gray-300 dark:border-gray-600 font-medium rounded-md shadow-sm text-gray-700 dark:text-gray-200 bg-white dark:bg-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary disabled:bg-gray-400"
            >
                {loading.careerPaths ? <Spinner className="text-gray-700 dark:text-gray-200" /> : <IconRocket className="w-5 h-5 mr-2" />}
                Explore Career Paths
            </button>
        </div>

        {careerPaths && (
            <div className="p-6 bg-white dark:bg-gray-800 rounded-lg shadow-md animate-fade-in-up">
                <h4 className="font-bold text-lg mb-2 flex items-center text-gray-900 dark:text-gray-100"><IconRocket className="w-5 h-5 mr-2 text-primary"/> Your Potential Career Trajectory</h4>
                <div className="flex items-center space-x-4 mb-4 text-xs text-gray-600 dark:text-gray-400">
                    <div className="flex items-center"><span className="w-3 h-3 rounded-full bg-green-200 mr-1.5"></span><span>Existing Skill</span></div>
                    <div className="flex items-center"><span className="w-3 h-3 rounded-full bg-yellow-200 mr-1.5"></span><span>Skill to Develop</span></div>
                </div>
                <div className="space-y-6">
                    {careerPaths.map(path => (
                        <div key={path.roleTitle} className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg bg-gray-50 dark:bg-gray-700">
                            <h5 className="font-bold text-md text-gray-900 dark:text-gray-100">{path.roleTitle}</h5>
                            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 mb-3">{path.justification}</p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <h6 className="font-semibold text-sm mb-2 text-gray-700 dark:text-gray-300">Your Existing Skills:</h6>
                                    <div className="flex flex-wrap gap-2">
                                        {path.existingSkills.map(s => <span key={s} className="bg-green-100 text-green-800 text-xs font-medium px-2.5 py-0.5 rounded-full">{s}</span>)}
                                    </div>
                                </div>
                                 <div>
                                    <h6 className="font-semibold text-sm mb-2 text-gray-700 dark:text-gray-300">Skills to Develop:</h6>
                                    <div className="flex flex-wrap gap-2">
                                        {path.skillsToDevelop.map(s => <span key={s} className="bg-yellow-100 text-yellow-800 text-xs font-medium px-2.5 py-0.5 rounded-full">{s}</span>)}
                                    </div>
                                </div>
                            </div>
                            <button
                                onClick={() => createLearningPlan(path.skillsToDevelop)}
                                disabled={loading.learningPlan}
                                className="mt-4 text-sm inline-flex items-center justify-center px-3 py-1.5 border border-transparent font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:bg-gray-400"
                            >
                              {loading.learningPlan ? (
                                    <>
                                        <Spinner className="h-4 w-4 mr-2" />
                                        <span>Creating...</span>
                                    </>
                                ) : (
                                    <>
                                        <IconLearningPlan className="w-4 h-4 mr-2" />
                                        <span>Create Learning Plan for this Path</span>
                                    </>
                                )}
                            </button>
                        </div>
                    ))}
                </div>
            </div>
        )}
    </div>
  );

  const renderDesignAndExport = () => (
    <div className="space-y-6">
      {/* ATS Check */}
      <div>
        <h3 className="font-bold text-lg mb-2 dark:text-gray-100">ATS Compatibility Check</h3>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">Run a quick check to see how well your resume might be parsed by an Applicant Tracking System.</p>
        <button onClick={handleAtsCheck} disabled={loading.ats} className="w-full inline-flex justify-center items-center px-4 py-2 border border-transparent font-medium rounded-md shadow-sm text-white bg-secondary hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-secondary">
          {loading.ats ? <Spinner /> : <IconCheck className="w-5 h-5 mr-2" />}
          Run ATS Check
        </button>
        {atsCheck && (
          <div className="mt-4 p-4 bg-white dark:bg-gray-800 rounded-lg shadow-md animate-fade-in-up">
            <h4 className="font-bold text-lg mb-4 text-black dark:text-white">ATS Report</h4>
            <div className="text-center mb-4">
              <p className="text-gray-600 dark:text-gray-400">ATS Score</p>
              <p className={`text-5xl font-bold ${atsCheck.atsScore > 80 ? 'text-green-500' : 'text-yellow-500'}`}>
                <AnimatedCounter endValue={atsCheck.atsScore} />
                <span className="text-3xl text-gray-400 dark:text-gray-500">/100</span>
              </p>
            </div>
            <ul className="list-disc list-inside text-sm text-black dark:text-gray-300 mt-4 pl-2 space-y-1">
              {atsCheck.suggestions.map((s, i) => <li key={i}>{s}</li>)}
            </ul>
          </div>
        )}
      </div>
      {/* Design */}
      <div className="p-4 bg-white dark:bg-gray-800 rounded-lg shadow">
        <h3 className="font-bold text-lg mb-4 text-black dark:text-white">Design &amp; Customization</h3>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Template</label>
            <div className="flex space-x-2 mt-1">
              {TEMPLATES.map(t => <button key={t.id} onClick={() => setTemplate(t.id)} className={`px-4 py-2 text-sm rounded-md ${template === t.id ? 'bg-primary text-white' : 'bg-gray-200 dark:bg-gray-700 dark:text-gray-200 hover:bg-gray-300 dark:hover:bg-gray-600'}`}>{t.name}</button>)}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">Font Family</label>
            <select value={style.fontFamily} onChange={e => setStyle(s => ({ ...s, fontFamily: e.target.value }))} className="mt-1 block w-full pl-3 pr-10 py-2 text-base bg-white dark:bg-gray-700 text-black dark:text-white border border-gray-300 dark:border-gray-600 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm rounded-md">
              {FONT_OPTIONS.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Primary Color</label>
            <div className="flex items-center space-x-3 mt-1">
              {COLOR_OPTIONS.map(c => (
                <button
                  key={c.id}
                  title={c.name}
                  aria-label={`Select ${c.name} color`}
                  onClick={() => setStyle(s => ({ ...s, primaryColor: c.hex }))}
                  className="w-8 h-8 rounded-full focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary"
                  style={{ backgroundColor: c.hex }}
                />
              ))}
              <label
                htmlFor="custom-color-picker"
                title="Custom Color"
                className="relative w-8 h-8 rounded-full border-2 border-gray-300 dark:border-gray-600 cursor-pointer overflow-hidden"
                style={{ backgroundColor: style.primaryColor }}
              >
                <input
                  id="custom-color-picker"
                  type="color"
                  value={style.primaryColor}
                  onChange={e => setStyle(s => ({ ...s, primaryColor: e.target.value }))}
                  className="absolute top-0 left-0 w-full h-full opacity-0 cursor-pointer"
                />
              </label>
            </div>
          </div>
        </div>
      </div>
      {/* Export */}
      <div className="p-4 bg-white dark:bg-gray-800 rounded-lg shadow">
        <h3 className="font-bold text-lg mb-4 dark:text-gray-100">Export Resume</h3>
        <div className="flex space-x-4">
          <button onClick={() => exportToPDF('resume-preview-content', 'resume')} className="flex-1 inline-flex justify-center items-center px-4 py-2 border border-transparent font-medium rounded-md shadow-sm text-white bg-red-600 hover:bg-red-700">
            <IconDownload className="w-5 h-5 mr-2" /> PDF
          </button>
          <button onClick={() => exportToDOCX(resumeData, 'resume')} className="flex-1 inline-flex justify-center items-center px-4 py-2 border border-transparent font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700">
            <IconDownload className="w-5 h-5 mr-2" /> DOCX
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-100 dark:bg-gray-900 font-sans">
      <header className="bg-white dark:bg-gray-800 shadow-sm sticky top-0 z-10">
        <div className="max-w-screen-2xl mx-auto py-4 px-4 sm:px-6 lg:px-8 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 flex items-center"><IconMagic className="w-6 h-6 mr-2 text-primary" />Intelligent Resume Generator</h1>
          <button
            onClick={toggleTheme}
            className="p-2 rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-primary"
            aria-label="Toggle theme"
          >
            {theme === 'light' ? <IconMoon className="w-6 h-6" /> : <IconSun className="w-6 h-6" />}
          </button>
        </div>
      </header>
      <main className="max-w-screen-2xl mx-auto py-6 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="bg-gray-50 dark:bg-slate-800/50 p-6 rounded-lg shadow-inner lg:col-span-5">
          {/* CV Uploader Section */}
          <div className="mb-6 p-4 border border-dashed border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 shadow-sm">
            <h3 className="font-bold text-lg text-gray-800 dark:text-gray-100">Start Here</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">Upload your existing CV to auto-fill the form.</p>
            <input
              type="file"
              id="resume-upload"
              className="hidden"
              accept=".pdf,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={handleResumeUpload}
              disabled={loading.parsing}
            />
            <label
              htmlFor="resume-upload"
              className={`w-full inline-flex justify-center items-center px-4 py-2 border border-transparent font-medium rounded-md shadow-sm text-white transition-colors
                         ${loading.parsing ? 'bg-gray-400' : 'bg-primary hover:bg-primary-dark cursor-pointer'}`}
            >
              {loading.parsing ? (
                <>
                  <Spinner />
                  <span className="ml-2">Parsing Your Resume...</span>
                </>
              ) : (
                <>
                  <IconUpload className="w-5 h-5 mr-2" />
                  <span>Upload & Parse CV</span>
                </>
              )}
            </label>
          </div>

          <div className="border-b border-gray-200 dark:border-gray-700 mb-4">
            <nav className="-mb-px flex space-x-4 overflow-x-auto" aria-label="Tabs">
              <button onClick={() => setActiveTab('edit')} className={`flex-shrink-0 whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'edit' ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-200'}`}>Edit Content</button>
              <button onClick={() => setActiveTab('analyze')} className={`flex-shrink-0 whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'analyze' ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-200'}`}>Job Analysis</button>
              <button onClick={() => setActiveTab('career')} className={`flex-shrink-0 whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'career' ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-200'}`}>Career Strategy</button>
              <button onClick={() => setActiveTab('design')} className={`flex-shrink-0 whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'design' ? 'border-primary text-primary' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-gray-400 dark:hover:text-gray-200'}`}>Design & Export</button>
            </nav>
          </div>
          {activeTab === 'edit' && renderForm()}
          {activeTab === 'analyze' && renderJobAnalysis()}
          {activeTab === 'career' && renderCareerStrategy()}
          {activeTab === 'design' && renderDesignAndExport()}
        </div>
        <div className="lg:col-span-7 flex justify-center items-start">
          <div className="transform scale-[0.8] lg:scale-[0.9] origin-top">
            <TemplateRenderer templateId={template} data={resumeData} style={style} />
          </div>
        </div>
      </main>
    </div>
  );
}

// Note: You will need to install lucide-react:
// npm install lucide-react
import React from 'react';
import { FileText, Download, Wand2, Search, Settings, FileDown, Brush, CheckCircle, AlertTriangle, Lightbulb, Trash2, PlusCircle, Star, UploadCloud, Briefcase, ClipboardList, UserCircle, MessageSquareQuote, GraduationCap, ExternalLink, Rocket, Sun, Moon, TrendingUp, DollarSign, Building, Code } from 'lucide-react';

interface IconProps {
  className?: string;
}

export const IconResume: React.FC<IconProps> = ({ className }) => <FileText className={className} />;
export const IconDownload: React.FC<IconProps> = ({ className }) => <Download className={className} />;
export const IconMagic: React.FC<IconProps> = ({ className }) => <Wand2 className={className} />;
export const IconAnalyze: React.FC<IconProps> = ({ className }) => <Search className={className} />;
export const IconSettings: React.FC<IconProps> = ({ className }) => <Settings className={className} />;
export const IconExport: React.FC<IconProps> = ({ className }) => <FileDown className={className} />;
export const IconDesign: React.FC<IconProps> = ({ className }) => <Brush className={className} />;
export const IconCheck: React.FC<IconProps> = ({ className }) => <CheckCircle className={className} />;
export const IconWarning: React.FC<IconProps> = ({ className }) => <AlertTriangle className={className} />;
export const IconSuggestion: React.FC<IconProps> = ({ className }) => <Lightbulb className={className} />;
export const IconTrash: React.FC<IconProps> = ({ className }) => <Trash2 className={className} />;
export const IconPlus: React.FC<IconProps> = ({ className }) => <PlusCircle className={className} />;
export const IconStar: React.FC<IconProps> = ({ className }) => <Star className={className} />;
export const IconUpload: React.FC<IconProps> = ({ className }) => <UploadCloud className={className} />;
export const IconInsights: React.FC<IconProps> = ({ className }) => <Briefcase className={className} />;
export const IconResponsibilities: React.FC<IconProps> = ({ className }) => <ClipboardList className={className} />;
export const IconCandidateProfile: React.FC<IconProps> = ({ className }) => <UserCircle className={className} />;
export const IconInterviewQuestions: React.FC<IconProps> = ({ className }) => <MessageSquareQuote className={className} />;
export const IconLearningPlan: React.FC<IconProps> = ({ className }) => <GraduationCap className={className} />;
export const IconExternalLink: React.FC<IconProps> = ({ className }) => <ExternalLink className={className} />;
export const IconRocket: React.FC<IconProps> = ({ className }) => <Rocket className={className} />;
export const IconSun: React.FC<IconProps> = ({ className }) => <Sun className={className} />;
export const IconMoon: React.FC<IconProps> = ({ className }) => <Moon className={className} />;
export const IconTrendingUp: React.FC<IconProps> = ({ className }) => <TrendingUp className={className} />;
export const IconDollarSign: React.FC<IconProps> = ({ className }) => <DollarSign className={className} />;
export const IconBuilding: React.FC<IconProps> = ({ className }) => <Building className={className} />;
export const IconCode: React.FC<IconProps> = ({ className }) => <Code className={className} />;
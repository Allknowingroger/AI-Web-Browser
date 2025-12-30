import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { GoogleGenAI } from '@google/genai';

const BackIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
);
const ForwardIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6"/></svg>
);
const RefreshIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
);
const GoIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="M12 5l7 7-7 7"/></svg>
);


const App: React.FC = () => {
  const [history, setHistory] = useState<string[]>(['https://gemini.google.com/faq']);
  const [historyIndex, setHistoryIndex] = useState<number>(0);
  const currentUrl = history[historyIndex];
  
  const [inputValue, setInputValue] = useState<string>(currentUrl);
  const [content, setContent] = useState<string>('');
  const [isStreaming, setIsStreaming] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const aiRef = useRef<GoogleGenAI | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const prevIsStreamingRef = useRef(isStreaming);

  useEffect(() => {
    try {
      aiRef.current = new GoogleGenAI({ apiKey: process.env.API_KEY! });
    } catch (e) {
      console.error(e);
      setError('Failed to initialize the AI model. Please check the API key.');
      setIsStreaming(false);
    }
  }, []);

  useEffect(() => {
    if (currentUrl && aiRef.current) {
        setInputValue(currentUrl);
        fetchWebsiteContent(currentUrl);
    }
  }, [currentUrl]);

  useEffect(() => {
    // This effect runs when streaming has just finished.
    if (prevIsStreamingRef.current && !isStreaming && !error && contentRef.current && aiRef.current) {
        const imagesToGenerate = contentRef.current.querySelectorAll<HTMLImageElement>('img[src^="gemini-image://"]');

        const generateImage = async (prompt: string): Promise<string> => {
            const ai = aiRef.current!;
            const response = await ai.models.generateImages({
                model: 'imagen-4.0-generate-001',
                prompt: prompt,
                config: {
                  numberOfImages: 1,
                  outputMimeType: 'image/jpeg',
                  aspectRatio: '16:9',
                },
            });
            return response.generatedImages[0].image.imageBytes;
        };

        imagesToGenerate.forEach(async (img) => {
          img.classList.add('loading-image');
          const rawPrompt = img.src.replace('gemini-image://', '');
          const decodedPrompt = decodeURIComponent(rawPrompt);

          try {
            const base64Data = await generateImage(decodedPrompt);
            img.src = `data:image/jpeg;base64,${base64Data}`;
            img.alt = decodedPrompt;
            img.onload = () => {
              img.classList.remove('loading-image');
            };
            img.onerror = () => {
                 img.classList.remove('loading-image');
                 img.classList.add('image-error');
                 img.alt = `Error loading image for: ${decodedPrompt}`;
            }
          } catch (e) {
            console.error(`Failed to generate image for prompt: "${decodedPrompt}"`, e);
            img.classList.remove('loading-image');
            img.classList.add('image-error');
            img.alt = `Failed to generate image: ${decodedPrompt}`;
          }
        });
    }
    prevIsStreamingRef.current = isStreaming;
  }, [isStreaming, error]);

  const fetchWebsiteContent = async (urlToFetch: string) => {
    setIsStreaming(true);
    setError('');
    setContent('');

    const ai = aiRef.current;
    if (!ai) {
        setError('AI model is not initialized.');
        setIsStreaming(false);
        return;
    }
    
    try {
      const prompt = `
        You are an advanced AI acting as a web browser. Your task is to generate the HTML content for a given URL.
        The generated HTML should be a plausible, well-structured, and visually rich representation of what might be on that webpage.
        
        RULES:
        1.  ONLY generate the content for the inside of the <body> tag. DO NOT include <html>, <head>, or <body> tags in your response.
        2.  Include plenty of clickable links (<a> tags with href attributes) to other plausible pages. This is crucial for navigation.
        3.  Incorporate relevant images using <img> tags to make the page visually appealing. Use at least 2-3 images if appropriate for the page content.
        4.  For each image, the 'src' attribute MUST follow this specific format: "gemini-image://[A descriptive prompt for the image]".
        5.  The prompt text itself MUST be URL-encoded to handle special characters. For example, a prompt like "A photorealistic cat sitting on a couch" should have a src of "gemini-image://A%20photorealistic%20cat%20sitting%20on%20a%20couch".
        6.  Use semantic HTML tags (e.g., <nav>, <main>, <article>, <h1>, <p>, <ul>).
        7.  The content should be creative and relevant to the URL: "${urlToFetch}".
      `;

      const responseStream = await ai.models.generateContentStream({
        model: 'gemini-2.5-flash',
        contents: prompt,
      });
      
      let accumulatedContent = "";
      for await (const chunk of responseStream) {
        accumulatedContent += chunk.text;
        setContent(accumulatedContent);
      }

    } catch (e: any) {
      console.error(e);
      setError(`Failed to generate content for ${urlToFetch}. ${e.message || 'An unknown error occurred.'}`);
    } finally {
      setIsStreaming(false);
    }
  };

  const navigateTo = (url: string) => {
    const newHistory = history.slice(0, historyIndex + 1);
    setHistory([...newHistory, url]);
    setHistoryIndex(newHistory.length);
  };
  
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let urlObject;
    try {
        urlObject = new URL(inputValue);
        navigateTo(urlObject.href);
    } catch (error) {
        if (!inputValue.startsWith('http://') && !inputValue.startsWith('https://')) {
            const assumedUrl = `https://${inputValue}`;
             try {
                urlObject = new URL(assumedUrl);
                navigateTo(urlObject.href);
             } catch (innerError) {
                setError(`Invalid URL: ${inputValue}`);
             }
        } else {
             setError(`Invalid URL: ${inputValue}`);
        }
    }
  };

  const handleLinkClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const anchor = target.closest('a');
    
    if (anchor && anchor.hasAttribute('href')) {
      e.preventDefault();
      try {
        const newUrl = new URL(anchor.getAttribute('href')!, currentUrl).href;
        navigateTo(newUrl);
        
        const contentArea = e.currentTarget.parentElement;
        if (contentArea) {
            contentArea.scrollTop = 0;
        }

      } catch (err) {
        console.error("Invalid link clicked:", anchor.href);
        setError(`The clicked link has an invalid URL: ${anchor.getAttribute('href')}`);
      }
    }
  };
  
  const handleBack = () => historyIndex > 0 && setHistoryIndex(historyIndex - 1);
  const handleForward = () => historyIndex < history.length - 1 && setHistoryIndex(historyIndex + 1);
  const handleRefresh = () => {
    if(!isStreaming) fetchWebsiteContent(currentUrl);
  };

  return (
    <div className="app-container" role="application" aria-label="AI Web Browser">
      <header className="browser-header">
         <div className="navigation-buttons">
            <button onClick={handleBack} disabled={historyIndex === 0} className="nav-button" aria-label="Back"><BackIcon /></button>
            <button onClick={handleForward} disabled={historyIndex >= history.length - 1} className="nav-button" aria-label="Forward"><ForwardIcon/></button>
            <button onClick={handleRefresh} disabled={isStreaming} className="nav-button" aria-label="Refresh"><RefreshIcon /></button>
         </div>
        <form className="address-bar-form" onSubmit={handleFormSubmit}>
          <input
            type="text"
            className="address-bar-input"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            aria-label="Website URL"
            placeholder="https://www.example.com"
          />
          <button type="submit" className="go-button" aria-label="Go to URL" disabled={isStreaming}><GoIcon /></button>
        </form>
      </header>
      <main className="content-area" aria-live="polite">
        {isStreaming && !content && (
          <div className="loading-container" role="status">
            <div className="loader"></div>
            <p>Generating {currentUrl}...</p>
          </div>
        )}
        {error && (
            <div className="error-container" role="alert">
                <p className="error-message">{error}</p>
            </div>
        )}
        <div
            ref={contentRef}
            className="generated-content"
            onClick={handleLinkClick}
            dangerouslySetInnerHTML={{ __html: content }}
         />
      </main>
    </div>
  );
};

const container = document.getElementById('root');
const root = createRoot(container!);
root.render(<App />);
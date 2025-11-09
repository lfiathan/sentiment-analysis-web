
import { useState, useEffect, useRef } from 'react';
import { pipeline, env, TextClassificationPipeline } from '@xenova/transformers';

// Force the model to be downloaded from the Hugging Face Hub
env.allowLocalModels = false;
// Disable the browser cache to avoid using a potentially stale HTML response
env.useBrowserCache = false;

// Define a type for the sentiment analysis result
interface SentimentResult {
  label: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL';
  score: number;
}

// Rate limiting configuration
const REQUEST_LIMIT = 5; // 5 requests
const TIME_WINDOW = 60 * 1000; // 60 seconds

const Sentiment = () => {
  const [text, setText] = useState('');
  const [result, setResult] = useState<SentimentResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('Initializing model...');
  const [rateLimitMessage, setRateLimitMessage] = useState('');
  
  // Use a ref to store the sentiment analysis pipeline
  const modelRef = useRef<TextClassificationPipeline | null>(null);

  useEffect(() => {
    const loadModel = async () => {
      setStatus('Loading model...');
      setProgress(0);
      try {
        // Load the sentiment analysis pipeline
        // @ts-ignore
        modelRef.current = await pipeline('sentiment-analysis', 'Xenova/distilbert-base-uncased-finetuned-sst-2-english', {
          progress_callback: (data) => {
            setStatus(data.status);
            setProgress(Math.round(data.progress));
            if (data.status === 'ready') {
              setStatus('Model loaded. Ready to analyze.')
              setTimeout(() => setStatus(''), 2000); // Clear status after 2 seconds
            }
          }
        });
      } catch (error) {
        console.error('Failed to load model:', error);
        setStatus('Failed to load model. Please refresh the page.');
      }
    };
    loadModel();
  }, []);

  const handleAnalyze = async () => {
    if (!text || !modelRef.current) return;

    const now = Date.now();
    const requestTimestamps = JSON.parse(localStorage.getItem('requestTimestamps') || '[]');
    const recentRequests = requestTimestamps.filter((timestamp: number) => now - timestamp < TIME_WINDOW);

    if (recentRequests.length >= REQUEST_LIMIT) {
      const timeToWait = Math.ceil((recentRequests[0] + TIME_WINDOW - now) / 1000);
      setRateLimitMessage(`You have exceeded the request limit. Please try again in ${timeToWait} seconds.`);
      return;
    }

    setLoading(true);
    setRateLimitMessage('');

    try {
      // Perform sentiment analysis
      // @ts-ignore
      const analysis = await modelRef.current(text);
      setResult(analysis[0] as SentimentResult);

      // Log the new request timestamp
      const newTimestamps = [...recentRequests, now];
      localStorage.setItem('requestTimestamps', JSON.stringify(newTimestamps));

    } catch (error) {
      console.error('Analysis failed:', error);
    } finally {
      setLoading(false);
    }
  };

  const getResultIcon = () => {
    if (!result) return '';
    switch (result.label) {
      case 'POSITIVE':
        return '😊';
      case 'NEGATIVE':
        return '😞';
      default:
        return '😐';
    }
  };

  return (
    <div className="sentiment-container">
      {status && progress < 100 && (
        <div className="loading-status">
          <p>{status} ({progress}%)</p>
          <div className="progress-bar">
            <div className="progress" style={{ width: `${progress}%` }}></div>
          </div>
        </div>
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        placeholder="Enter text to analyze..."
        disabled={!modelRef.current || loading}
      />
      <button onClick={handleAnalyze} disabled={!text || !modelRef.current || loading || !!rateLimitMessage}>
        {loading ? 'Analyzing...' : 'Analyze'}
      </button>
      {rateLimitMessage && <p className="rate-limit-message">{rateLimitMessage}</p>}
      {result && (
        <div className={`result-card ${result.label.toLowerCase()}`}>
          <h3>{getResultIcon()} {result.label}</h3>
          <p>Score: {result.score.toFixed(4)}</p>
        </div>
      )}
    </div>
  );
};

export default Sentiment;

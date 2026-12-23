/** A quiz in the conversation: choose, see the right answer and the passage it is in. */
import React from 'react';
import { useEnzime } from '../../context/EnzimeContext';
import { answerQuiz } from '../conversation';
import { quizScore } from '../quiz';
import type { ChatMessage } from '../types';

export const QuizCard: React.FC<{ message: ChatMessage }> = ({ message }) => {
  const { openSource } = useEnzime();
  const quiz = message.quiz!;
  const sources = message.sources ?? [];
  const score = quizScore(quiz);

  return (
    <div className="flex flex-col gap-gutter-md">
      <p className="text-body-sm text-on-surface-variant">
        Quiz on {quiz.articleTitle}
        {message.modelName ? ` · written ${message.engine === 'on_device' ? 'on this device' : 'online'} by ${message.modelName}` : ''}
      </p>
      <ol className="flex flex-col gap-gutter-lg">
        {quiz.questions.map((question, i) => {
          const done = question.picked !== undefined;
          const source = sources.find((s) => s.n === question.source);
          return (
            <li key={i} className="flex flex-col gap-gutter-xs">
              <p className="text-body-md text-on-surface font-medium">{i + 1}. {question.q}</p>
              <div className="flex flex-col gap-1.5" role="group" aria-label={`Choices for question ${i + 1}`}>
                {question.options.map((option, choice) => {
                  const right = done && choice === question.answer;
                  const wrong = done && choice === question.picked && choice !== question.answer;
                  return (
                    <button
                      key={choice}
                      type="button"
                      disabled={done}
                      aria-pressed={question.picked === choice}
                      onClick={() => answerQuiz(message.id, i, choice)}
                      className={`min-h-[44px] text-left px-gutter-md py-gutter-xs rounded border text-body-md ${
                        right
                          ? 'bg-success-container text-on-surface border-primary font-semibold'
                          : wrong
                          ? 'bg-tertiary-container text-on-surface border-tertiary'
                          : 'bg-surface-container-lowest text-on-surface border-outline-variant hover:border-primary'
                      }`}
                    >
                      {option}
                      {right ? ' (right answer)' : wrong ? ' (your choice)' : ''}
                    </button>
                  );
                })}
              </div>
              {done && (
                <p role="status" className="text-body-sm text-on-surface-variant">
                  {question.picked === question.answer ? 'Right.' : 'Not this time.'} {question.why}{' '}
                  {source && (
                    <button type="button" onClick={() => openSource(source)} className="text-primary hover:underline min-h-[28px]">
                      Open the passage
                    </button>
                  )}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {score.answered === score.of && (
        <p role="status" className="text-body-md text-on-surface font-medium">
          {score.right} of {score.of} right.
        </p>
      )}
    </div>
  );
};

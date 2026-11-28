"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";

import QuizBuilderForm, {
  type QuizQuestionDraft,
} from "@/components/courses/QuizBuilderForm";
import { getQuizForLecturer, updateQuiz } from "@/services/api";

export default function EditQuizPage() {
  const params = useParams();
  const router = useRouter();
  const courseId = params.id as string;
  const topicId = params.topicId as string;
  const quizId = params.quizId as string;

  const [loading, setLoading] = useState(true);
  const [initialData, setInitialData] = useState<{
    title: string;
    durationMinutes: number;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    questions: QuizQuestionDraft[];
  } | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await getQuizForLecturer(quizId);
        const q = res.quiz;
        setInitialData({
          title: q.title ?? "",
          durationMinutes: q.durationMinutes ?? 0,
          shuffleQuestions: q.shuffleQuestions !== false,
          shuffleOptions: q.shuffleOptions !== false,
          questions: (q.questions ?? []).map((item: any) => ({
            questionText: item.questionText ?? "",
            options: (item.options ?? []).map((opt: any) => ({
              text: opt.text ?? "",
              isCorrect: Boolean(opt.isCorrect),
            })),
          })),
        });
      } catch {
        toast.error("Failed to load quiz");
      } finally {
        setLoading(false);
      }
    };
    if (quizId) void load();
  }, [quizId]);

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!initialData) {
    return (
      <div className="py-20 text-center text-slate-500">Quiz not found.</div>
    );
  }

  return (
    <QuizBuilderForm
      heading="Edit Quiz"
      subtitle="Update quiz title, time limit, or questions."
      backHref={`/courses/${courseId}/topic/${topicId}`}
      submitLabel="Save Quiz Changes"
      initialTitle={initialData.title}
      initialDurationMinutes={initialData.durationMinutes}
      initialShuffleQuestions={initialData.shuffleQuestions}
      initialShuffleOptions={initialData.shuffleOptions}
      initialQuestions={initialData.questions}
      onSubmit={async ({
        title,
        durationMinutes,
        shuffleQuestions,
        shuffleOptions,
        questions,
      }) => {
        try {
          await updateQuiz(quizId, {
            title,
            durationMinutes,
            shuffleQuestions,
            shuffleOptions,
            questions,
          });
          toast.success("Quiz updated!");
          router.push(`/courses/${courseId}/topic/${topicId}`);
        } catch {
          toast.error("Failed to update quiz");
        }
      }}
    />
  );
}

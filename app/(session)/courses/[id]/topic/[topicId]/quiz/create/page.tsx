"use client";

import React from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";

import QuizBuilderForm from "@/components/courses/QuizBuilderForm";
import api from "@/services/api";

export default function CreateQuizPage() {
  const params = useParams();
  const router = useRouter();
  const courseId = params.id as string;
  const topicId = params.topicId as string;

  return (
    <QuizBuilderForm
      heading="Create Quiz"
      subtitle="Design a new quiz manually or bulk import questions from CSV / JSON."
      backHref={`/courses/${courseId}/topic/${topicId}`}
      submitLabel="Publish Quiz"
      onSubmit={async ({
        title,
        durationMinutes,
        shuffleQuestions,
        shuffleOptions,
        questions,
      }) => {
        try {
          await api.post("/topics/quiz", {
            topicId,
            title,
            durationMinutes,
            shuffleQuestions,
            shuffleOptions,
            questions,
          });
          toast.success("Quiz created successfully!");
          router.push(`/courses/${courseId}/topic/${topicId}`);
        } catch {
          toast.error("Failed to create quiz");
        }
      }}
    />
  );
}
